import { AfterViewInit, Component, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DifferenceRow, InterpolationMath, MethodResult, Point } from './math.component';

type InputMode = 'manual' | 'file' | 'function';
type FunctionMode = 'sin' | 'cos' | 'expPlusX' | 'x2ln';
type MarkerShape = 'circle' | 'square' | 'triangle';

interface PlotArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ChartHitPoint {
  canvasX: number;
  canvasY: number;
  label: string;
  priority: number;
}

interface ChartTooltip {
  left: number;
  top: number;
  text: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent implements AfterViewInit {
  @ViewChild('chartCanvas') chartCanvas?: ElementRef<HTMLCanvasElement>;

  inputMode: InputMode = 'manual';
  rawInput = '';
  xInput: number | string = 2.114;

  functionMode: FunctionMode = 'sin';
  functionA: number | string = 0;
  functionB: number | string = 1.5;
  functionCount: number | string = 7;
  activeFunctionMode?: FunctionMode;

  points: Point[] = [];
  differenceRows: DifferenceRow[] = [];
  differenceHeaders: string[] = [];
  results: MethodResult[] = [];
  errorMessage = '';
  logMessage = '';
  comparisonMessage = '';
  chartTooltip?: ChartTooltip;

  readonly variant = InterpolationMath.variant15;
  readonly tests = InterpolationMath.testPresets;

  private chartHitPoints: ChartHitPoint[] = [];
  private chartHoverPoint?: ChartHitPoint;
  private chartSelectedPoint?: ChartHitPoint;

  ngAfterViewInit(): void {
    this.loadVariant15();
  }

  setInputMode(mode: InputMode): void {
    this.inputMode = mode;
    this.clearResults();
  }

  loadVariant15(): void {
    this.rawInput = InterpolationMath.pointsToRaw(this.variant.points);
    this.xInput = this.variant.x1 ?? 2.114;
    this.inputMode = 'manual';
    this.activeFunctionMode = undefined;
    this.clearResults(false);
    this.logMessage = 'Исходная таблица загружена.';
    window.setTimeout(() => this.drawChart(), 0);
  }

  loadTest(index: number): void {
    const preset = this.tests[index];
    if (!preset) {
      return;
    }

    this.rawInput = InterpolationMath.pointsToRaw(preset.points);
    this.xInput = preset.x1 ?? preset.points[Math.floor(preset.points.length / 2)].x;
    this.inputMode = 'manual';
    this.activeFunctionMode = undefined;
    this.clearResults(false);
    this.logMessage = `Загружен набор данных: ${preset.name}.`;
    window.setTimeout(() => this.drawChart(), 0);
  }

  buildFromFunction(): void {
    try {
      const a = InterpolationMath.parseNumber(this.functionA);
      const b = InterpolationMath.parseNumber(this.functionB);
      const count = InterpolationMath.parseNumber(this.functionCount);
      const points = InterpolationMath.buildFunctionPoints(this.functionMode, a, b, count);

      this.rawInput = InterpolationMath.pointsToRaw(points);
      this.inputMode = 'manual';
      this.activeFunctionMode = this.functionMode;
      this.xInput = points[Math.floor(points.length / 2)].x;
      this.clearResults(false);
      this.logMessage = `Таблица сформирована по функции ${InterpolationMath.functionLabel(this.functionMode)}.`;
      window.setTimeout(() => this.drawChart(), 0);
    } catch (error) {
      this.handleError(error);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      this.rawInput = String(reader.result ?? '');
      this.inputMode = 'manual';
      this.activeFunctionMode = undefined;
      this.clearResults(false);
      this.logMessage = `Данные загружены из файла: ${file.name}.`;
      input.value = '';
      window.setTimeout(() => this.drawChart(), 0);
    };

    reader.onerror = () => {
      this.errorMessage = 'Не удалось прочитать файл.';
    };

    reader.readAsText(file);
  }

  calculate(): void {
    try {
      this.errorMessage = '';
      this.logMessage = '';
      this.comparisonMessage = '';
      this.chartTooltip = undefined;
      this.chartHoverPoint = undefined;
      this.chartSelectedPoint = undefined;

      const x = InterpolationMath.parseNumber(this.xInput);
      const points = InterpolationMath.parsePoints(this.rawInput);

      this.points = points;
      this.differenceRows = InterpolationMath.finiteDifferenceRows(points);
      this.differenceHeaders = Array.from({ length: points.length - 1 }, (_, index) => this.differenceHeader(index + 1));

      this.results = [
        InterpolationMath.lagrange(points, x),
        InterpolationMath.newtonFinite(points, x),
        InterpolationMath.gauss(points, x),
      ];

      this.comparisonMessage = InterpolationMath.compareResults(this.results);
      this.logMessage = `Расчет выполнен для x = ${InterpolationMath.format(x)}.`;
      window.setTimeout(() => this.drawChart(), 0);
    } catch (error) {
      this.handleError(error);
    }
  }

  clearResults(clearLog = true): void {
    this.errorMessage = '';
    this.results = [];
    this.differenceRows = [];
    this.differenceHeaders = [];
    this.comparisonMessage = '';
    this.points = [];
    this.chartTooltip = undefined;
    this.chartHoverPoint = undefined;
    this.chartSelectedPoint = undefined;

    if (clearLog) {
      this.logMessage = '';
    }
  }

  exportResultsToFile(): void {
    if (!this.results.length) {
      return;
    }

    const lines = [
      'Лабораторная работа №5. Интерполяция функции',
      'Методы: Лагранж, Ньютон с конечными разностями, Гаусс.',
      '',
      'Исходные точки:',
      ...this.points.map((point) => `${InterpolationMath.format(point.x, 8)} ${InterpolationMath.format(point.y, 8)}`),
      '',
      'Таблица конечных разностей:',
      ['i', 'x', 'y', ...this.differenceHeaders].join('\t'),
      ...this.differenceRows.map((row) => [
        row.index,
        InterpolationMath.format(row.x, 8),
        InterpolationMath.format(row.y, 8),
        ...row.diffs.map((diff) => (diff === null ? '' : InterpolationMath.format(diff, 8))),
      ].join('\t')),
      '',
      'Результаты:',
      ...this.results.flatMap((result) => [
        `${result.name} (${result.formulaType}): f(${InterpolationMath.format(result.x)}) ≈ ${InterpolationMath.format(result.value, 10)}`,
        ...(result.warning ? [`Предупреждение: ${result.warning}`] : []),
        ...result.details.map((detail) => `  ${detail}`),
      ]),
      '',
      this.comparisonMessage,
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lab5_interpolation.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  format(value: number | null | undefined, digits = 6): string {
    if (value === null || value === undefined) {
      return '—';
    }

    return InterpolationMath.format(value, digits);
  }

  onChartClick(event: MouseEvent): void {
    const hitPoint = this.findNearestChartPoint(event, 14);

    if (!hitPoint) {
      this.chartSelectedPoint = undefined;
      this.chartTooltip = undefined;
      this.drawChart();
      return;
    }

    this.chartSelectedPoint = hitPoint;
    this.showChartTooltip(hitPoint);
    this.drawChart();
  }

  onChartMouseMove(event: MouseEvent): void {
    const canvas = this.chartCanvas?.nativeElement;
    const hitPoint = this.findNearestChartPoint(event, 12);

    if (canvas) {
      canvas.style.cursor = hitPoint ? 'pointer' : 'default';
    }

    this.chartHoverPoint = hitPoint;

    if (hitPoint) {
      this.showChartTooltip(hitPoint);
    } else if (!this.chartSelectedPoint) {
      this.chartTooltip = undefined;
    }

    this.drawChart();
  }

  clearChartHover(): void {
    const canvas = this.chartCanvas?.nativeElement;
    if (canvas) {
      canvas.style.cursor = 'default';
    }

    this.chartHoverPoint = undefined;

    if (!this.chartSelectedPoint) {
      this.chartTooltip = undefined;
    }

    this.drawChart();
  }

  get functionLabel(): string {
    return InterpolationMath.functionLabel(this.functionMode);
  }

  private handleError(error: unknown): void {
    this.results = [];
    this.differenceRows = [];
    this.differenceHeaders = [];
    this.comparisonMessage = '';
    this.chartTooltip = undefined;
    this.chartHoverPoint = undefined;
    this.chartSelectedPoint = undefined;
    this.errorMessage = error instanceof Error ? error.message : 'Произошла неизвестная ошибка.';
  }

  private drawChart(): void {
    const canvas = this.chartCanvas?.nativeElement;
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    let points: Point[];

    try {
      points = InterpolationMath.parsePoints(this.rawInput);
    } catch {
      points = [];
    }

    const parentWidth = canvas.parentElement?.clientWidth ?? 860;
    canvas.width = Math.max(620, parentWidth - 40);
    canvas.height = 420;
    this.chartHitPoints = [];

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (points.length < 2) {
      this.drawEmptyChart(ctx, canvas);
      return;
    }

    const normalized = InterpolationMath.normalizePoints(points);
    const left = normalized[0].x;
    const right = normalized[normalized.length - 1].x;
    const samples = Array.from({ length: 220 }, (_, index) => left + ((right - left) * index) / 219);

    const nodeSeries = normalized;
    const lagrangeSeries = this.safeBuildSeries(samples, (x) => InterpolationMath.lagrange(normalized, x).value);
    const newtonSeries = this.safeBuildSeries(samples, (x) => InterpolationMath.newtonFinite(normalized, x).value);
    const gaussSeries = this.safeBuildSeries(samples, (x) => InterpolationMath.gauss(normalized, x).value);
    const sourceSeries = this.activeFunctionMode
      ? this.safeBuildSeries(samples, (x) => InterpolationMath.evaluateFunction(this.activeFunctionMode!, x))
      : [];
    const resultSeries = this.results.map((result) => ({ x: result.x, y: result.value }));

    const allY = [
      ...nodeSeries.map((point) => point.y),
      ...lagrangeSeries.map((point) => point.y),
      ...newtonSeries.map((point) => point.y),
      ...gaussSeries.map((point) => point.y),
      ...sourceSeries.map((point) => point.y),
      ...resultSeries.map((point) => point.y),
    ].filter(Number.isFinite);

    const minY = Math.min(...allY);
    const maxY = Math.max(...allY);
    const yPadding = Math.max((maxY - minY) * 0.12, 0.2);
    const plot: PlotArea = {
      x: 55,
      y: 25,
      width: canvas.width - 85,
      height: canvas.height - 80,
    };

    const xToCanvas = (x: number) => plot.x + ((x - left) / (right - left)) * plot.width;
    const yToCanvas = (y: number) => plot.y + plot.height - ((y - (minY - yPadding)) / (maxY - minY + 2 * yPadding)) * plot.height;

    this.drawGrid(ctx, canvas, plot);
    this.drawAxesLabels(ctx, plot, left, right, minY - yPadding, maxY + yPadding);

    if (sourceSeries.length) {
      this.drawLine(ctx, sourceSeries, xToCanvas, yToCanvas, '#6f42c1', 2, []);
    }

    this.drawLine(ctx, lagrangeSeries, xToCanvas, yToCanvas, '#343a40', 2.2, []);
    this.drawLine(ctx, newtonSeries, xToCanvas, yToCanvas, '#007bff', 2, [7, 4]);
    this.drawLine(ctx, gaussSeries, xToCanvas, yToCanvas, '#28a745', 2, [2, 4]);

    this.drawSampleMarkers(ctx, newtonSeries, xToCanvas, yToCanvas, '#007bff', 'square');
    this.drawSampleMarkers(ctx, gaussSeries, xToCanvas, yToCanvas, '#28a745', 'triangle');
    this.drawNodes(ctx, nodeSeries, xToCanvas, yToCanvas);
    this.drawResultMarkers(ctx, this.results, xToCanvas, yToCanvas);
    this.drawSelectedX(ctx, xToCanvas, plot);
    this.drawLegend(ctx, canvas, Boolean(sourceSeries.length));
    this.drawActiveHitPoint(ctx, this.chartSelectedPoint ?? this.chartHoverPoint);
  }

  private safeBuildSeries(samples: number[], evaluator: (x: number) => number): Point[] {
    const result: Point[] = [];

    for (const x of samples) {
      try {
        const y = evaluator(x);
        if (Number.isFinite(y)) {
          result.push({ x, y });
        }
      } catch {
        // Для графика просто пропускаем недоступные точки.
      }
    }

    return result;
  }

  private drawEmptyChart(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
    ctx.fillStyle = '#6c757d';
    ctx.font = '16px Segoe UI';
    ctx.textAlign = 'center';
    ctx.fillText('Введите точки и нажмите «Вычислить»', canvas.width / 2, canvas.height / 2);
  }

  private drawGrid(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, plot: PlotArea): void {
    ctx.strokeStyle = '#e9ecef';
    ctx.lineWidth = 1;
    ctx.setLineDash([]);

    for (let i = 0; i <= 10; i++) {
      const x = plot.x + (plot.width * i) / 10;
      ctx.beginPath();
      ctx.moveTo(x, plot.y);
      ctx.lineTo(x, plot.y + plot.height);
      ctx.stroke();
    }

    for (let i = 0; i <= 8; i++) {
      const y = plot.y + (plot.height * i) / 8;
      ctx.beginPath();
      ctx.moveTo(plot.x, y);
      ctx.lineTo(plot.x + plot.width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#adb5bd';
    ctx.strokeRect(plot.x, plot.y, plot.width, plot.height);
    ctx.fillStyle = '#495057';
    ctx.font = '13px Segoe UI';
    ctx.textAlign = 'right';
    ctx.fillText('y', plot.x - 12, plot.y + 10);
    ctx.textAlign = 'center';
    ctx.fillText('x', canvas.width - 20, plot.y + plot.height + 30);
  }

  private drawAxesLabels(ctx: CanvasRenderingContext2D, plot: PlotArea, minX: number, maxX: number, minY: number, maxY: number): void {
    ctx.fillStyle = '#495057';
    ctx.font = '12px Segoe UI';

    for (let i = 0; i <= 5; i++) {
      const x = plot.x + (plot.width * i) / 5;
      const value = minX + ((maxX - minX) * i) / 5;
      ctx.textAlign = 'center';
      ctx.fillText(InterpolationMath.format(value, 3), x, plot.y + plot.height + 20);
    }

    for (let i = 0; i <= 4; i++) {
      const y = plot.y + plot.height - (plot.height * i) / 4;
      const value = minY + ((maxY - minY) * i) / 4;
      ctx.textAlign = 'right';
      ctx.fillText(InterpolationMath.format(value, 3), plot.x - 8, y + 4);
    }
  }

  private drawLine(
    ctx: CanvasRenderingContext2D,
    points: Point[],
    xToCanvas: (x: number) => number,
    yToCanvas: (y: number) => number,
    color: string,
    width: number,
    dash: number[] = [],
  ): void {
    if (points.length < 2) {
      return;
    }

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(xToCanvas(points[0].x), yToCanvas(points[0].y));

    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(xToCanvas(points[i].x), yToCanvas(points[i].y));
    }

    ctx.stroke();
    ctx.restore();
  }

  private drawNodes(ctx: CanvasRenderingContext2D, points: Point[], xToCanvas: (x: number) => number, yToCanvas: (y: number) => number): void {
    ctx.save();
    ctx.fillStyle = '#dc3545';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;

    points.forEach((point, index) => {
      const x = xToCanvas(point.x);
      const y = yToCanvas(point.y);
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.chartHitPoints.push({
        canvasX: x,
        canvasY: y,
        priority: 3,
        label: `Узел ${index}: x = ${InterpolationMath.format(point.x, 8)}, y = ${InterpolationMath.format(point.y, 8)}`,
      });
    });

    ctx.restore();
  }

  private drawSampleMarkers(
    ctx: CanvasRenderingContext2D,
    points: Point[],
    xToCanvas: (x: number) => number,
    yToCanvas: (y: number) => number,
    color: string,
    shape: MarkerShape,
  ): void {
    if (!points.length) {
      return;
    }

    const step = Math.max(1, Math.floor(points.length / 18));
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;

    for (let i = 0; i < points.length; i += step) {
      this.drawMarkerShape(ctx, xToCanvas(points[i].x), yToCanvas(points[i].y), shape, 4);
    }

    ctx.restore();
  }

  private drawResultMarkers(
    ctx: CanvasRenderingContext2D,
    results: MethodResult[],
    xToCanvas: (x: number) => number,
    yToCanvas: (y: number) => number,
  ): void {
    const shapes: MarkerShape[] = ['circle', 'square', 'triangle'];
    const colors = ['#343a40', '#007bff', '#28a745'];

    ctx.save();
    ctx.lineWidth = 2;

    results.forEach((result, index) => {
      const x = xToCanvas(result.x);
      const y = yToCanvas(result.value);
      ctx.fillStyle = colors[index % colors.length];
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.82;
      this.drawMarkerShape(ctx, x, y, shapes[index % shapes.length], 8 + index * 2);
      this.chartHitPoints.push({
        canvasX: x,
        canvasY: y,
        priority: 4,
        label: `${result.name}: f(${InterpolationMath.format(result.x)}) ≈ ${InterpolationMath.format(result.value, 10)}`,
      });
    });

    ctx.restore();
  }

  private drawMarkerShape(ctx: CanvasRenderingContext2D, x: number, y: number, shape: MarkerShape, size: number): void {
    ctx.beginPath();

    if (shape === 'square') {
      ctx.rect(x - size / 2, y - size / 2, size, size);
    } else if (shape === 'triangle') {
      ctx.moveTo(x, y - size / 2);
      ctx.lineTo(x + size / 2, y + size / 2);
      ctx.lineTo(x - size / 2, y + size / 2);
      ctx.closePath();
    } else {
      ctx.arc(x, y, size / 2, 0, Math.PI * 2);
    }

    ctx.fill();
    ctx.stroke();
  }

  private drawSelectedX(ctx: CanvasRenderingContext2D, xToCanvas: (x: number) => number, plot: PlotArea): void {
    try {
      const selectedX = InterpolationMath.parseNumber(this.xInput);
      const canvasX = xToCanvas(selectedX);

      if (canvasX < plot.x || canvasX > plot.x + plot.width) {
        return;
      }

      ctx.save();
      ctx.strokeStyle = '#fd7e14';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(canvasX, plot.y);
      ctx.lineTo(canvasX, plot.y + plot.height);
      ctx.stroke();
      ctx.restore();
    } catch {
      // Некорректный x не отображаем на графике.
    }
  }

  private drawLegend(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, hasSourceFunction: boolean): void {
    const items = [
      ...(hasSourceFunction ? [{ label: 'Исходная функция', color: '#6f42c1', dash: [] as number[], shape: 'line' }] : []),
      { label: 'Лагранж', color: '#343a40', dash: [] as number[], shape: 'line' },
      { label: 'Ньютон', color: '#007bff', dash: [7, 4], shape: 'line' },
      { label: 'Гаусс', color: '#28a745', dash: [2, 4], shape: 'line' },
      { label: 'Узлы', color: '#dc3545', dash: [] as number[], shape: 'point' },
      { label: 'X', color: '#fd7e14', dash: [6, 4], shape: 'line' },
    ];

    ctx.save();
    ctx.font = '13px Segoe UI';
    ctx.textAlign = 'left';

    let x = 60;
    const y = canvas.height - 18;

    items.forEach((item) => {
      ctx.strokeStyle = item.color;
      ctx.fillStyle = item.color;
      ctx.lineWidth = 2;
      ctx.setLineDash(item.dash);

      if (item.shape === 'point') {
        ctx.beginPath();
        ctx.arc(x + 7, y - 8, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(x, y - 8);
        ctx.lineTo(x + 18, y - 8);
        ctx.stroke();
      }

      ctx.setLineDash([]);
      ctx.fillStyle = '#495057';
      ctx.fillText(item.label, x + 24, y - 4);
      x += ctx.measureText(item.label).width + 58;
    });

    ctx.restore();
  }

  private drawActiveHitPoint(ctx: CanvasRenderingContext2D, point?: ChartHitPoint): void {
    if (!point) {
      return;
    }

    ctx.save();
    ctx.strokeStyle = '#fd7e14';
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(point.canvasX, point.canvasY, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private findNearestChartPoint(event: MouseEvent, radius: number): ChartHitPoint | undefined {
    const canvas = this.chartCanvas?.nativeElement;
    if (!canvas || !this.chartHitPoints.length) {
      return undefined;
    }

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mouseX = (event.clientX - rect.left) * scaleX;
    const mouseY = (event.clientY - rect.top) * scaleY;

    const candidates = this.chartHitPoints
      .map((point) => ({
        point,
        distance: Math.hypot(mouseX - point.canvasX, mouseY - point.canvasY),
      }))
      .filter((item) => item.distance <= radius)
      .sort((a, b) => a.distance - b.distance || b.point.priority - a.point.priority);

    if (!candidates.length) {
      return undefined;
    }

    const main = candidates[0].point;
    const groupedLabels = candidates
      .filter((item) => Math.hypot(item.point.canvasX - main.canvasX, item.point.canvasY - main.canvasY) <= 8)
      .sort((a, b) => b.point.priority - a.point.priority)
      .map((item) => item.point.label);

    return {
      canvasX: main.canvasX,
      canvasY: main.canvasY,
      priority: main.priority,
      label: Array.from(new Set(groupedLabels)).join('\n'),
    };
  }

  private showChartTooltip(point: ChartHitPoint): void {
    const canvas = this.chartCanvas?.nativeElement;
    if (!canvas) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    this.chartTooltip = {
      left: canvas.offsetLeft + point.canvasX / scaleX + 12,
      top: canvas.offsetTop + point.canvasY / scaleY - 10,
      text: point.label,
    };
  }

  private differenceHeader(order: number): string {
    return order === 1 ? 'Δy' : `Δ${this.toSuperscript(order)}y`;
  }

  private toSuperscript(value: number): string {
    const map: Record<string, string> = {
      '0': '⁰',
      '1': '¹',
      '2': '²',
      '3': '³',
      '4': '⁴',
      '5': '⁵',
      '6': '⁶',
      '7': '⁷',
      '8': '⁸',
      '9': '⁹',
    };

    return String(value)
      .split('')
      .map((digit) => map[digit] ?? digit)
      .join('');
  }
}
