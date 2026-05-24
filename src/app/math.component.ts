export interface Point {
  x: number;
  y: number;
}

export interface DifferenceRow {
  index: number;
  x: number;
  y: number;
  diffs: Array<number | null>;
}

export interface MethodResult {
  name: string;
  formulaType: string;
  x: number;
  value: number;
  details: string[];
  warning?: string;
}

export interface PresetData {
  name: string;
  points: Point[];
  x1?: number;
  x2?: number;
}

export class InterpolationMath {
  private static readonly EPS = 1e-9;

  static readonly variant15: PresetData = {
    name: 'Исходная таблица',
    x1: 2.114,
    x2: 2.216,
    points: [
      { x: 2.10, y: 3.7587 },
      { x: 2.15, y: 4.1861 },
      { x: 2.20, y: 4.9218 },
      { x: 2.25, y: 5.3487 },
      { x: 2.30, y: 5.9275 },
      { x: 2.35, y: 6.4193 },
      { x: 2.40, y: 7.0839 },
    ],
  };

  static readonly testPresets: PresetData[] = [
    InterpolationMath.variant15,
    {
      name: 'Тест: линейная таблица',
      points: [
        { x: 0, y: 1 },
        { x: 0.5, y: 1.9 },
        { x: 1, y: 3.1 },
        { x: 1.5, y: 4.05 },
        { x: 2, y: 5.2 },
      ],
      x1: 0.75,
      x2: 1.25,
    },
    {
      name: 'Тест: sin(x) на равномерной сетке',
      points: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5].map((x) => ({ x, y: Math.sin(x) })),
      x1: 0.35,
      x2: 0.85,
    },
    {
      name: 'Тест: y = x^2 + 2x + 1',
      points: [-1, -0.5, 0, 0.5, 1, 1.5, 2].map((x) => ({ x, y: x * x + 2 * x + 1 })),
      x1: 0.25,
      x2: 1.15,
    },
  ];

  static parseNumber(value: string | number): number {
    if (typeof value === 'number') {
      return value;
    }

    const normalized = value.trim().replace(',', '.');
    const parsed = Number(normalized);

    if (!Number.isFinite(parsed)) {
      throw new Error(`Некорректное число: "${value}"`);
    }

    return parsed;
  }

  static parsePoints(rawInput: string): Point[] {
    const lines = rawInput
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      throw new Error('Нужно ввести минимум две точки');
    }

    const points = lines.map((line, index) => {
      const parts = line.replace(/;/g, ' ').split(/\s+/).filter(Boolean);

      if (parts.length < 2) {
        throw new Error(`В строке ${index + 1} должно быть два числа: x и y`);
      }

      return {
        x: InterpolationMath.parseNumber(parts[0]),
        y: InterpolationMath.parseNumber(parts[1]),
      };
    });

    return InterpolationMath.normalizePoints(points);
  }

  static normalizePoints(points: Point[]): Point[] {
    if (points.length < 2) {
      throw new Error('Нужно минимум две точки');
    }

    const sorted = [...points].sort((a, b) => a.x - b.x);

    for (let i = 1; i < sorted.length; i++) {
      if (Math.abs(sorted[i].x - sorted[i - 1].x) < InterpolationMath.EPS) {
        throw new Error(`Найдены повторяющиеся узлы x = ${sorted[i].x}. Узлы интерполяции должны быть различны`);
      }
    }

    return sorted;
  }

  static pointsToRaw(points: Point[]): string {
    return points
      .map((point) => `${InterpolationMath.format(point.x, 8)} ${InterpolationMath.format(point.y, 8)}`)
      .join('\n');
  }

  static finiteDifferences(points: Point[]): number[][] {
    const normalized = InterpolationMath.normalizePoints(points);
    const differences: number[][] = [normalized.map((point) => point.y)];

    for (let order = 1; order < normalized.length; order++) {
      const previous = differences[order - 1];
      differences[order] = [];

      for (let i = 0; i < previous.length - 1; i++) {
        differences[order][i] = previous[i + 1] - previous[i];
      }
    }

    return differences;
  }

  static finiteDifferenceRows(points: Point[]): DifferenceRow[] {
    const normalized = InterpolationMath.normalizePoints(points);
    const differences = InterpolationMath.finiteDifferences(normalized);

    return normalized.map((point, rowIndex) => ({
      index: rowIndex,
      x: point.x,
      y: point.y,
      diffs: Array.from({ length: normalized.length - 1 }, (_, diffOrderIndex) => {
        const order = diffOrderIndex + 1;
        return differences[order][rowIndex] ?? null;
      }),
    }));
  }

  static isEqualStep(points: Point[], tolerance = 1e-7): boolean {
    if (points.length < 3) {
      return true;
    }

    const normalized = InterpolationMath.normalizePoints(points);
    const h = normalized[1].x - normalized[0].x;

    for (let i = 2; i < normalized.length; i++) {
      if (Math.abs((normalized[i].x - normalized[i - 1].x) - h) > tolerance) {
        return false;
      }
    }

    return true;
  }

  static getStep(points: Point[]): number {
    const normalized = InterpolationMath.normalizePoints(points);
    if (normalized.length < 2) {
      throw new Error('Невозможно определить шаг, недостаточно точек.');
    }

    return normalized[1].x - normalized[0].x;
  }

  static lagrange(points: Point[], x: number): MethodResult {
    const normalized = InterpolationMath.normalizePoints(points);
    let result = 0;
    const details: string[] = [];

    normalized.forEach((pointI, i) => {
      let basis = 1;

      normalized.forEach((pointJ, j) => {
        if (i !== j) {
          basis *= (x - pointJ.x) / (pointI.x - pointJ.x);
        }
      });

      const term = pointI.y * basis;
      result += term;
      details.push(`l${i} = ${InterpolationMath.format(basis)}, y${i}·l${i} = ${InterpolationMath.format(term)}`);
    });

    return {
      name: 'Многочлен Лагранжа',
      formulaType: 'форма Лагранжа',
      x,
      value: result,
      details,
      warning: InterpolationMath.getExtrapolationWarning(normalized, x),
    };
  }

  static newtonFinite(points: Point[], x: number): MethodResult {
    const normalized = InterpolationMath.normalizePoints(points);
    InterpolationMath.assertEqualStep(normalized, 'Метод Ньютона с конечными разностями');

    const differences = InterpolationMath.finiteDifferences(normalized);
    const n = normalized.length;
    const h = InterpolationMath.getStep(normalized);
    const middle = (normalized[0].x + normalized[n - 1].x) / 2;
    const useForward = x <= middle;
    const details: string[] = [];
    let result: number;
    let t: number;
    let product = 1;

    if (useForward) {
      t = (x - normalized[0].x) / h;
      result = normalized[0].y;
      details.push(`Выбрана запись Ньютона вперед: t = (x - x0) / h = ${InterpolationMath.format(t)}`);
      details.push(`Начальное значение: y0 = ${InterpolationMath.format(result)}`);

      for (let order = 1; order < n; order++) {
        product *= t - (order - 1);
        const term = (product / InterpolationMath.factorial(order)) * differences[order][0];
        result += term;
        details.push(`Член ${order}: ${InterpolationMath.format(term)} через Δ^${order}y0 = ${InterpolationMath.format(differences[order][0])}`);
      }
    } else {
      t = (x - normalized[n - 1].x) / h;
      result = normalized[n - 1].y;
      details.push(`Выбрана запись Ньютона назад: t = (x - xn) / h = ${InterpolationMath.format(t)}`);
      details.push(`Начальное значение: yn = ${InterpolationMath.format(result)}`);

      for (let order = 1; order < n; order++) {
        product *= t + (order - 1);
        const diffValue = differences[order][n - order - 1];
        const term = (product / InterpolationMath.factorial(order)) * diffValue;
        result += term;
        details.push(`Член ${order}: ${InterpolationMath.format(term)} через ∇^${order}yn = Δ^${order}y${n - order - 1} = ${InterpolationMath.format(diffValue)}`);
      }
    }

    return {
      name: 'Многочлен Ньютона с конечными разностями',
      formulaType: useForward ? 'Ньютон вперед' : 'Ньютон назад',
      x,
      value: result,
      details,
      warning: InterpolationMath.getExtrapolationWarning(normalized, x),
    };
  }

  static gauss(points: Point[], x: number): MethodResult {
    const normalized = InterpolationMath.normalizePoints(points);
    InterpolationMath.assertEqualStep(normalized, 'Метод Гаусса');

    const n = normalized.length;
    const differences = InterpolationMath.finiteDifferences(normalized);
    const h = InterpolationMath.getStep(normalized);
    const centerIndex = Math.floor((n - 1) / 2);
    const center = normalized[centerIndex];
    const t = (x - center.x) / h;
    const useFirstFormula = x >= center.x;
    const details: string[] = [
      `Центральный узел a = x${centerIndex} = ${InterpolationMath.format(center.x)}`,
      `t = (x - a) / h = ${InterpolationMath.format(t)}`,
      useFirstFormula
        ? 'Выбрана запись Гаусса вперед, так как x ≥ a.'
        : 'Выбрана запись Гаусса назад, так как x < a.',
    ];

    let result = center.y;
    const skippedTerms: number[] = [];

    for (let order = 1; order < n; order++) {
      const { relativeStartIndex, factorOffsets } = useFirstFormula
        ? InterpolationMath.gaussFirstTermInfo(order)
        : InterpolationMath.gaussSecondTermInfo(order);

      const diffStartIndex = centerIndex + relativeStartIndex;

      if (diffStartIndex < 0 || diffStartIndex >= differences[order].length) {
        skippedTerms.push(order);
        continue;
      }

      const product = factorOffsets.reduce((acc, offset) => acc * (t - offset), 1);
      const diffValue = differences[order][diffStartIndex];
      const term = (product / InterpolationMath.factorial(order)) * diffValue;
      result += term;

      details.push(
        `Член ${order}: ${InterpolationMath.format(term)} через Δ^${order}y${InterpolationMath.signedIndex(relativeStartIndex)} = ${InterpolationMath.format(diffValue)}`,
      );
    }

    let warning = InterpolationMath.getExtrapolationWarning(normalized, x);

    if (Math.abs(t) > 1) {
      warning = [warning, 'Метод Гаусса лучше применять около середины таблицы: здесь |t| > 1.'].filter(Boolean).join(' ');
    }

    if (skippedTerms.length) {
      warning = [warning, `Некоторые члены формулы Гаусса пропущены из-за нехватки соседних узлов: ${skippedTerms.join(', ')}.`]
        .filter(Boolean)
        .join(' ');
    }

    return {
      name: 'Многочлен Гаусса',
      formulaType: useFirstFormula ? 'Гаусс вперед' : 'Гаусс назад',
      x,
      value: result,
      details,
      warning,
    };
  }

  static evaluateFunction(functionName: string, x: number): number {
    switch (functionName) {
      case 'sin':
        return Math.sin(x);
      case 'cos':
        return Math.cos(x);
      case 'expPlusX':
        return Math.exp(-x) + x;
      case 'x2ln':
        if (x <= 0) {
          throw new Error('Для функции x² + ln(x) все x должны быть больше 0.');
        }
        return x * x + Math.log(x);
      default:
        throw new Error('Неизвестная функция.');
    }
  }

  static functionLabel(functionName: string): string {
    switch (functionName) {
      case 'sin':
        return 'sin(x)';
      case 'cos':
        return 'cos(x)';
      case 'expPlusX':
        return 'e^(-x) + x';
      case 'x2ln':
        return 'x² + ln(x)';
      default:
        return functionName;
    }
  }

  static buildFunctionPoints(functionName: string, a: number, b: number, count: number): Point[] {
    if (!Number.isInteger(count) || count < 2) {
      throw new Error('Количество точек должно быть целым числом не меньше 2.');
    }

    if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) {
      throw new Error('Интервал задан некорректно. Левая и правая границы должны быть разными числами.');
    }

    const left = Math.min(a, b);
    const right = Math.max(a, b);
    const h = (right - left) / (count - 1);

    return Array.from({ length: count }, (_, index) => {
      const x = left + h * index;
      return { x, y: InterpolationMath.evaluateFunction(functionName, x) };
    });
  }

  static compareResults(results: MethodResult[]): string {
    if (!results.length) {
      return '';
    }

    const values = results.map((result) => result.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min;

    return `Максимальное расхождение между формами записи: ${InterpolationMath.format(spread)}.`;
  }

  static format(value: number, digits = 6): string {
    if (!Number.isFinite(value)) {
      return 'NaN';
    }

    const rounded = Number(value.toFixed(digits));
    return rounded.toLocaleString('ru-RU', {
      maximumFractionDigits: digits,
      useGrouping: false,
    });
  }

  private static assertEqualStep(points: Point[], methodName: string): void {
    if (!InterpolationMath.isEqualStep(points)) {
      throw new Error(`${methodName} требует равноотстоящие узлы. Для неравномерной сетки используйте Лагранжа или Ньютона с разделенными разностями.`);
    }
  }

  private static getExtrapolationWarning(points: Point[], x: number): string | undefined {
    const left = points[0].x;
    const right = points[points.length - 1].x;

    if (x < left || x > right) {
      return 'Аргумент находится вне таблицы: выполняется экстраполяция, погрешность может быть большой.';
    }

    return undefined;
  }

  private static factorial(n: number): number {
    let result = 1;
    for (let i = 2; i <= n; i++) {
      result *= i;
    }

    return result;
  }

  private static gaussFirstTermInfo(order: number): { relativeStartIndex: number; factorOffsets: number[] } {
    if (order % 2 === 1) {
      const r = (order + 1) / 2;
      return {
        relativeStartIndex: -(r - 1),
        factorOffsets: InterpolationMath.range(-(r - 1), r - 1),
      };
    }

    const r = order / 2;
    return {
      relativeStartIndex: -r,
      factorOffsets: InterpolationMath.range(-(r - 1), r),
    };
  }

  private static gaussSecondTermInfo(order: number): { relativeStartIndex: number; factorOffsets: number[] } {
    if (order % 2 === 1) {
      const r = (order + 1) / 2;
      return {
        relativeStartIndex: -r,
        factorOffsets: InterpolationMath.range(-(r - 1), r - 1),
      };
    }

    const r = order / 2;
    return {
      relativeStartIndex: -r,
      factorOffsets: InterpolationMath.range(-r, r - 1),
    };
  }

  private static range(from: number, to: number): number[] {
    const result: number[] = [];
    for (let value = from; value <= to; value++) {
      result.push(value);
    }

    return result;
  }

  private static signedIndex(index: number): string {
    if (index > 0) {
      return `+${index}`;
    }

    return `${index}`;
  }
}
