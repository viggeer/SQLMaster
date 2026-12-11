function invalidInitScript(message) {
  const error = new Error(message);
  error.code = 'INVALID_INIT_SCRIPT';
  return error;
}

export function validateDatasetInitScript(script) {
  if (typeof script !== 'string') {
    throw invalidInitScript('Скрипт набора данных отсутствует.');
  }
  const withoutComments = script.replace(/--[^\n]*/g, '').trim();
  const statements = withoutComments.split(';').map((statement) => statement.trim()).filter(Boolean);

  if (statements.length === 0) {
    throw invalidInitScript('Скрипт набора данных не содержит инструкций.');
  }

  for (const statement of statements) {
    if (!/^(CREATE\s+(?:TABLE|INDEX)|ALTER\s+TABLE|INSERT\s+INTO)\b/i.test(statement)) {
      throw invalidInitScript('Скрипт набора данных содержит недопустимую инструкцию.');
    }

    const withoutStrings = statement.replace(/'(?:''|[^'])*'/g, "''");
    if (/(?:CREATE\s+TABLE|ALTER\s+TABLE|INSERT\s+INTO|REFERENCES)\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:`[^`]+`|[a-z_][a-z0-9_]*)\s*\./i.test(withoutStrings)) {
      throw invalidInitScript('Скрипт набора данных не должен содержать имена схем.');
    }
  }

  return statements;
}
