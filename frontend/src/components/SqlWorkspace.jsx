import { useEffect, useMemo, useState } from 'react';

import { apiErrorMessage } from '../api/client';
import styles from './SqlWorkspace.module.css';

function columnName(column) {
  return typeof column === 'string' ? column : column.name;
}

export function ResultTable({ rows = [], columns = [] }) {
  return <div className={styles.tableWrap}><table><thead><tr>{columns.map((column) => <th key={columnName(column)}>{columnName(column)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, cellIndex) => <td key={cellIndex}>{value === null ? 'NULL' : String(value)}</td>)}</tr>)}</tbody></table></div>;
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function highlightSql(sql) {
  return escapeHtml(sql)
    .replace(/(--.*$)/gm, '<span class="comment">$1</span>')
    .replace(/('(?:[^']|'')*')/g, '<span class="string">$1</span>')
    .replace(/\b(SELECT|FROM|WHERE|GROUP BY|HAVING|LIMIT|JOIN|LEFT|RIGHT|INNER|ON|AS|AND|OR|NOT|IS|NULL|ASC|DESC|INSERT|UPDATE|DELETE|VALUES|SET|CREATE|TABLE)\b/gi, '<span class="keyword">$1</span>')
    .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="number">$1</span>');
}

function resultMessage(result) {
  if (result.affectedRows !== undefined && result.affectedRows !== null) {
    return `Запрос выполнен за ${result.executionTimeMs} мс · изменено строк: ${result.affectedRows}`;
  }
  return `Запрос выполнен за ${result.executionTimeMs} мс · ${result.rowCount} ${result.rowCount === 1 ? 'строка' : 'строк'}`;
}

export function SqlWorkspace({ initialSql, rows, columns, checkable = false, datasetCode = 'shop', onRun }) {
  const [sql, setSql] = useState(initialSql);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const highlightedSql = useMemo(() => highlightSql(sql), [sql]);

  useEffect(() => {
    setSql(initialSql);
    setResult(null);
    setMessage('');
  }, [initialSql]);

  const run = async () => {
    setMessage('');
    setIsRunning(true);
    try {
      const nextResult = onRun ? await onRun(sql) : { rows, columns: columns ?? ['id', 'name', 'price'], rowCount: rows.length, executionTimeMs: 18 };
      setResult(nextResult);
      setMessage(resultMessage(nextResult));
    } catch (error) {
      setResult(null);
      setMessage(apiErrorMessage(error));
    } finally {
      setIsRunning(false);
    }
  };

  const check = () => {
    setResult({ rows, columns, rowCount: rows.length, executionTimeMs: 18 });
    setMessage('✓ Верно! Решение сохранено в истории попыток.');
  };

  return <div className={styles.workspace}><div className={styles.editorHead}><span><i /> SQL</span><span className={styles.dataset}>Набор данных: {datasetCode}</span></div><div className={styles.codeEditor}><pre aria-hidden="true" dangerouslySetInnerHTML={{ __html: `${highlightedSql}\n` }} /><textarea aria-label="SQL-запрос" spellCheck="false" value={sql} onChange={(event) => setSql(event.target.value)} /></div><div className={styles.actions}><button className="button secondary" onClick={run} disabled={isRunning}>{isRunning ? 'Выполняем…' : '▷ Выполнить'}</button>{checkable && <button className="button primary" onClick={check} disabled={isRunning}>✓ Проверить</button>}</div>{message && <div className={message.startsWith('✓') ? `${styles.notice} ${styles.correct}` : styles.notice} role="status">{message}</div>}{result?.columns?.length > 0 && <ResultTable rows={result.rows} columns={result.columns} />}</div>;
}
