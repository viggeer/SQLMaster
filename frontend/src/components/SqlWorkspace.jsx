import { HighlightStyle, defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { sql } from '@codemirror/lang-sql';
import { tags } from '@lezer/highlight';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { useEffect, useRef, useState } from 'react';

import { apiErrorMessage } from '../api/client';
import styles from './SqlWorkspace.module.css';

function columnName(column) {
  return typeof column === 'string' ? column : column.name;
}

export function ResultTable({ rows = [], columns = [], truncated = false }) {
  if (columns.length === 0) {
    return null;
  }

  return <><div className={styles.tableWrap}><table><thead><tr>{columns.map((column, index) => <th key={`${columnName(column)}-${index}`}>{columnName(column)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, cellIndex) => <td key={cellIndex}>{value === null ? 'NULL' : String(value)}</td>)}</tr>)}</tbody></table></div>{truncated && <p className={styles.truncated}>Показаны первые 1000 строк результата.</p>}</>;
}

function resultMessage(result) {
  if (result.affectedRows !== undefined && result.affectedRows !== null) {
    return `Запрос выполнен за ${result.executionTimeMs} мс · изменено строк: ${result.affectedRows}`;
  }
  return `Запрос выполнен за ${result.executionTimeMs} мс · ${result.rowCount} ${result.rowCount === 1 ? 'строка' : 'строк'}`;
}

function SqlEditor({ value, onChange, onRun }) {
  const host = useRef(null);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);

  useEffect(() => {
    onChangeRef.current = onChange;
    onRunRef.current = onRun;
  }, [onChange, onRun]);

  useEffect(() => {
    const view = new EditorView({
      state: EditorState.create({
        doc: value,
        extensions: [
          sql(),
          syntaxHighlighting(HighlightStyle.define([
            { tag: tags.keyword, color: '#80e0c2', fontWeight: '700' }
          ])),
          syntaxHighlighting(defaultHighlightStyle),
          EditorView.theme({
            '&': { backgroundColor: '#1e2a33', color: '#d9e6e1' },
            '.cm-gutters': { backgroundColor: '#19242c', color: '#71817d', border: '0' },
            '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'rgba(132, 215, 192, .08)' },
            '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'rgba(132, 215, 192, .3)' },
            '.cm-cursor': { borderLeftColor: '#f8fffc' }
          }),
          keymap.of([{ key: 'Mod-Enter', run: () => { onRunRef.current(); return true; } }]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current(update.state.doc.toString());
            }
          })
        ]
      }),
      parent: host.current
    });
    return () => view.destroy();
  }, []);

  return <div className={styles.codeEditor} ref={host} />;
}

export function SqlWorkspace({ initialSql, rows, columns, checkable = false, datasetCode = 'shop', onRun, onCheck }) {
  const [sqlCode, setSqlCode] = useState(initialSql);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    setSqlCode(initialSql);
    setResult(null);
    setMessage('');
  }, [initialSql]);

  const run = async () => {
    setMessage('');
    setIsRunning(true);
    try {
      const nextResult = onRun ? await onRun(sqlCode) : { rows, columns: columns ?? ['id', 'name', 'price'], rowCount: rows.length, executionTimeMs: 18 };
      setResult(nextResult);
      setMessage(resultMessage(nextResult));
    } catch (error) {
      setResult(null);
      setMessage(apiErrorMessage(error));
    } finally {
      setIsRunning(false);
    }
  };

  const check = async () => {
    setMessage('');
    setIsRunning(true);
    try {
      if (!onCheck) {
        setResult({ rows, columns: columns ?? ['id', 'name', 'price'], rowCount: rows.length, executionTimeMs: 18 });
        setMessage('✓ Верно! Решение сохранено в истории попыток.');
        return;
      }
      const response = await onCheck(sqlCode);
      setResult(response.result ?? null);
      setMessage(`${response.status === 'correct' ? '✓ ' : ''}${response.feedback}`);
    } catch (error) {
      setResult(null);
      setMessage(apiErrorMessage(error));
    } finally {
      setIsRunning(false);
    }
  };

  return <div className={styles.workspace}><div className={styles.editorHead}><span><i /> SQL</span><span className={styles.dataset}>Набор данных: {datasetCode}</span></div><SqlEditor key={initialSql} value={sqlCode} onChange={setSqlCode} onRun={run} /><div className={styles.actions}><button className="button secondary" onClick={run} disabled={isRunning}>{isRunning ? 'Выполняем…' : '▷ Выполнить'}</button>{checkable && <button className="button primary" onClick={check} disabled={isRunning}>{isRunning ? 'Проверяем…' : '✓ Проверить'}</button>}</div>{message && <div className={message.startsWith('✓') ? `${styles.notice} ${styles.correct}` : styles.notice} role="status">{message}</div>}{result && <ResultTable rows={result.rows} columns={result.columns} truncated={result.truncated} />}</div>;
}
