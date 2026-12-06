import { ResultComparator } from '../../src/services/result-comparator.js';

const comparator = new ResultComparator();

function result({ columns = [{ name: 'value', type: 'INT' }], rows = [], truncated = false } = {}) {
  return { columns, rows, truncated };
}

describe('ResultComparator', () => {
  test('принимает равные результаты с разными псевдонимами и порядком строк', () => {
    const comparison = comparator.compare(
      result({ columns: [{ name: 'идентификатор', type: 'INT' }], rows: [[2], [1]] }),
      result({ columns: [{ name: 'id', type: 'INT' }], rows: [[1], [2]] }),
      false
    );

    expect(comparison).toEqual({ status: 'correct', feedback: 'Верно!' });
  });

  test('учитывает порядок строк, когда он значим', () => {
    const comparison = comparator.compare(result({ rows: [[2], [1]] }), result({ rows: [[1], [2]] }), true);
    expect(comparison).toMatchObject({ status: 'incorrect' });
  });

  test('различает NULL и строковое значение', () => {
    const comparison = comparator.compare(
      result({ columns: [{ name: 'city', type: 'VARCHAR' }], rows: [[null]] }),
      result({ columns: [{ name: 'city', type: 'VARCHAR' }], rows: [['null']] }),
      false
    );
    expect(comparison).toMatchObject({ status: 'incorrect' });
  });

  test('сравнивает числовые значения с точностью до шести знаков', () => {
    const comparison = comparator.compare(
      result({ columns: [{ name: 'price', type: 'DECIMAL(10,2)' }], rows: [['12.3456784']] }),
      result({ columns: [{ name: 'price', type: 'DECIMAL(10,2)' }], rows: [[12.34567849]] }),
      false
    );
    expect(comparison).toMatchObject({ status: 'correct' });
  });

  test.each([
    [result({ columns: [{ name: 'id', type: 'INT' }], rows: [[1]] }), result({ columns: [], rows: [[1]] })],
    [result({ rows: [[1]] }), result({ rows: [[1], [2]] })]
  ])('возвращает incorrect при отличии структуры или количества строк', (actual, expected) => {
    expect(comparator.compare(actual, expected, false)).toMatchObject({ status: 'incorrect' });
  });

  test('возвращает error для усечённого результата', () => {
    expect(comparator.compare(result({ truncated: true }), result(), false)).toEqual({
      status: 'error',
      feedback: 'Слишком много строк в результате запроса.'
    });
  });
});
