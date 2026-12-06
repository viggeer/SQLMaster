import { ApiError } from '../middleware/errors.js';

const allowedStatements = {
  readonly: new Set(['SELECT', 'WITH']),
  sandbox: new Set(['SELECT', 'WITH', 'INSERT', 'UPDATE', 'DELETE'])
};

const forbiddenWords = new Set([
  'LOAD_FILE',
  'SLEEP',
  'BENCHMARK',
  'GET_LOCK',
  'RELEASE_LOCK',
  'IS_FREE_LOCK'
]);

const systemSchemas = new Set(['MYSQL', 'PERFORMANCE_SCHEMA', 'SYS']);

function sqlError(message) {
  return new ApiError(400, 'SQL_NOT_ALLOWED', message);
}

function isWordStart(character) {
  return /[A-Za-z_]/.test(character);
}

function isWordPart(character) {
  return /[A-Za-z0-9_$]/.test(character);
}

function readQuoted(sql, start, quote) {
  let index = start + 1;
  let value = '';

  while (index < sql.length) {
    const character = sql[index];
    if (character === quote) {
      if (sql[index + 1] === quote) {
        value += quote;
        index += 2;
        continue;
      }
      return { value, nextIndex: index + 1 };
    }
    if ((quote === "'" || quote === '"') && character === '\\' && index + 1 < sql.length) {
      value += sql[index + 1];
      index += 2;
      continue;
    }
    value += character;
    index += 1;
  }

  throw sqlError('Незавершённая строка или идентификатор в SQL-запросе.');
}

function tokenize(sql) {
  const tokens = [];
  let index = 0;

  while (index < sql.length) {
    const character = sql[index];
    const nextCharacter = sql[index + 1];

    if (/\s/.test(character)) {
      index += 1;
      continue;
    }
    if (character === '-' && nextCharacter === '-') {
      index += 2;
      while (index < sql.length && sql[index] !== '\n' && sql[index] !== '\r') {
        index += 1;
      }
      continue;
    }
    if (character === '#') {
      index += 1;
      while (index < sql.length && sql[index] !== '\n' && sql[index] !== '\r') {
        index += 1;
      }
      continue;
    }
    if (character === '/' && nextCharacter === '*') {
      const end = sql.indexOf('*/', index + 2);
      if (end === -1) {
        throw sqlError('Незавершённый комментарий в SQL-запросе.');
      }
      index = end + 2;
      continue;
    }
    if (character === "'" || character === '"' || character === '`') {
      const quoted = readQuoted(sql, index, character);
      tokens.push({ type: character === '`' ? 'identifier' : 'string', value: quoted.value });
      index = quoted.nextIndex;
      continue;
    }
    if (isWordStart(character)) {
      const start = index;
      index += 1;
      while (index < sql.length && isWordPart(sql[index])) {
        index += 1;
      }
      tokens.push({ type: 'word', value: sql.slice(start, index).toUpperCase() });
      continue;
    }
    if (character === '@' && nextCharacter === '@') {
      tokens.push({ type: 'symbol', value: '@@' });
      index += 2;
      continue;
    }

    tokens.push({ type: 'symbol', value: character });
    index += 1;
  }

  return tokens;
}

function firstStatement(tokens) {
  let index = 0;
  while (tokens[index]?.value === '(') {
    index += 1;
  }
  return tokens[index]?.value;
}

function isSystemSchemaReference(tokens, index) {
  const token = tokens[index];
  const name = token.type === 'identifier' ? token.value.toUpperCase() : token.value;
  return systemSchemas.has(name) && tokens[index + 1]?.value === '.';
}

function hasForbiddenInto(tokens, context, statement) {
  const intoIndex = tokens.findIndex((token) => token.value === 'INTO');
  if (intoIndex === -1) {
    return false;
  }
  if (tokens[intoIndex + 1]?.value === 'OUTFILE' || tokens[intoIndex + 1]?.value === 'DUMPFILE') {
    return true;
  }
  return context === 'readonly' || statement !== 'INSERT';
}

export class SqlGuard {
  constructor({ maxSqlLength }) {
    this.maxSqlLength = maxSqlLength;
  }

  validate(sql, context) {
    if (!allowedStatements[context]) {
      throw new Error(`Неизвестный контур SQL: ${context}`);
    }
    if (typeof sql !== 'string' || !sql.trim()) {
      throw sqlError('Введите SQL-запрос.');
    }
    if (sql.length > this.maxSqlLength) {
      throw sqlError(`Длина SQL-запроса превышает ${this.maxSqlLength} символов.`);
    }

    const tokens = tokenize(sql);
    const semicolonIndexes = tokens
      .map((token, index) => (token.value === ';' ? index : -1))
      .filter((index) => index !== -1);
    if (semicolonIndexes.length > 1 || (semicolonIndexes.length === 1 && semicolonIndexes[0] !== tokens.length - 1)) {
      throw sqlError('Разрешена только одна SQL-инструкция.');
    }

    const statement = firstStatement(tokens);
    if (!allowedStatements[context].has(statement)) {
      throw sqlError('Этот SQL-оператор не разрешён в данном режиме.');
    }
    if (hasForbiddenInto(tokens, context, statement)) {
      throw sqlError('Конструкция INTO не разрешена в SQL-запросе.');
    }

    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index];
      const next = tokens[index + 1]?.value;
      const pair = `${token.value} ${next}`;

      if (forbiddenWords.has(token.value)) {
        throw sqlError(`Конструкция ${token.value} не разрешена в SQL-запросе.`);
      }
      if (token.value === '@@') {
        throw sqlError('Чтение системных переменных не разрешено в SQL-запросе.');
      }
      if (pair === 'FOR UPDATE' || pair === 'FOR SHARE' || pair === 'LOCK IN' || pair === 'IN SHARE') {
        throw sqlError('Блокирующее чтение не разрешено в SQL-запросе.');
      }
      if (isSystemSchemaReference(tokens, index)) {
        throw sqlError('Обращение к системным схемам не разрешено в SQL-запросе.');
      }
    }

    return { tokens };
  }
}
