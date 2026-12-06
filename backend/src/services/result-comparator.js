function resultError(message) {
  return { status: 'error', feedback: message };
}

function isNumericColumn(column) {
  return /^(?:TINYINT|SMALLINT|MEDIUMINT|INT|INTEGER|BIGINT|DECIMAL|NUMERIC|FLOAT|DOUBLE|REAL)/i.test(column.type ?? '');
}

function normalizeValue(value, column) {
  if (value === null) {
    return { type: 'null', value: null };
  }
  if (value instanceof Date) {
    return { type: 'date', value: value.toISOString() };
  }
  if (isNumericColumn(column) || (typeof value === 'string' && /^[-+]?\d+(?:\.\d+)?$/.test(value))) {
    const number = Number(value);
    if (Number.isFinite(number)) {
      return { type: 'number', value: Number(number.toFixed(6)) };
    }
  }
  return { type: 'value', value: String(value) };
}

function normalizedRows(result) {
  return result.rows.map((row) => row.map((value, index) => normalizeValue(value, result.columns[index])));
}

function equalRows(first, second) {
  return JSON.stringify(first) === JSON.stringify(second);
}

function sortRows(rows) {
  return [...rows].sort((first, second) => JSON.stringify(first).localeCompare(JSON.stringify(second)));
}

export class ResultComparator {
  compare(actual, expected, isOrderSignificant) {
    if (actual.truncated || expected.truncated) {
      return resultError('Слишком много строк в результате запроса.');
    }
    if (actual.columns.length !== expected.columns.length) {
      return {
        status: 'incorrect',
        feedback: `Ожидалось ${expected.columns.length} столбцов, получено ${actual.columns.length}.`
      };
    }
    if (actual.rows.length !== expected.rows.length) {
      return {
        status: 'incorrect',
        feedback: `Ожидалось ${expected.rows.length} строк, получено ${actual.rows.length}.`
      };
    }

    const actualRows = normalizedRows(actual);
    const expectedRows = normalizedRows(expected);
    const equal = isOrderSignificant
      ? equalRows(actualRows, expectedRows)
      : equalRows(sortRows(actualRows), sortRows(expectedRows));

    return equal
      ? { status: 'correct', feedback: 'Верно!' }
      : { status: 'incorrect', feedback: 'Данные не совпадают с ожидаемым результатом.' };
  }
}
