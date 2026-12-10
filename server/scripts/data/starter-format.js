export const integer = (name, min, max) => ({ kind: 'integer', name, min, max });
export const integers = (name, length, min, max) => ({ kind: 'integers', name, length, min, max });
export const word = (name, min = 1, max = 100000) => ({ kind: 'word', name, min, max });
export const pairs = (name, length, min, max) => ({ kind: 'pairs', name, length, min, max });
export const grid = (name, rows, columns) => ({ kind: 'grid', name, length: rows, columns });

export function formatConstraint(field) {
  const { kind, name, min, max } = field;
  if (kind === 'grid') return `Each cell of ${name} is either 0 or 1.`;
  if (kind === 'word') return `${name} contains ${min} to ${max} lowercase English letters.`;
  return `${min} ≤ ${kind === 'integer' ? name : `each integer in ${name}`} ≤ ${max}.`;
}

export function javaStarter(layout) {
  const lines = layout.flatMap(({ kind, name, length, columns }) => {
    switch (kind) {
      case 'integer': return [`int ${name} = scanner.nextInt();`];
      case 'word': return [`String ${name} = scanner.hasNext() ? scanner.next() : "";`];
      case 'integers': return [
        `int[] ${name} = new int[${length}];`,
        `for (int i = 0; i < ${length}; i++) ${name}[i] = scanner.nextInt();`,
      ];
      case 'pairs':
      case 'grid': {
        const width = columns ?? 2;
        return [
          `int[][] ${name} = new int[${length}][${width}];`,
          `for (int i = 0; i < ${length}; i++) {`,
          `    for (int j = 0; j < ${width}; j++) ${name}[i][j] = scanner.nextInt();`,
          '}',
        ];
      }
      default: throw new Error('Unsupported starter input layout');
    }
  });
  return [
    'import java.util.Scanner;', '', 'public class Main {',
    '    public static void main(String[] args) {', '        Scanner scanner = new Scanner(System.in);',
    ...lines.map((line) => `        ${line}`), '', '        // Write your solution here.', '    }', '}', '',
  ].join('\n');
}

export function parseFixtureInput(layout, input) {
  const tokens = input.trim() ? input.trim().split(/\s+/) : [];
  let offset = 0;
  const values = {};
  function readInteger(min, max) {
    const token = tokens[offset++];
    if (!/^-?\d+$/.test(token ?? '')) throw new Error('Expected an integer token');
    const value = Number(token);
    if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error('Integer outside constraints');
    return value;
  }
  for (const { kind, name, length, columns, min, max } of layout) {
    switch (kind) {
      case 'integer':
        values[name] = readInteger(min, max);
        break;
      case 'word': {
        const token = tokens[offset] ?? '';
        if (token) offset += 1;
        if (!/^[a-z]*$/.test(token) || token.length < min || token.length > max) throw new Error('Word outside constraints');
        values[name] = token;
        break;
      }
      case 'integers':
        values[name] = Array.from({ length: values[length] }, () => readInteger(min, max));
        break;
      case 'pairs':
        values[name] = Array.from({ length: values[length] }, () => [readInteger(min, max), readInteger(min, max)]);
        break;
      case 'grid':
        values[name] = Array.from({ length: values[length] }, () =>
          Array.from({ length: values[columns] }, () => readInteger(0, 1)));
        break;
      default:
        throw new Error('Unsupported fixture input layout');
    }
  }
  if (offset !== tokens.length) throw new Error('Unexpected extra input tokens');
  return values;
}
