import type { RenderList } from '../../../contracts/engine';

export interface CanvasViewportSegment {
  type: 'text' | 'focusable';
  x: number;
  text: string;
  focused?: boolean;
  focusId?: string;
  targetKind?: 'link' | 'input' | 'select';
}

export interface CanvasViewportRow {
  index: number;
  segments: readonly CanvasViewportSegment[];
}

export interface CanvasViewportFrame {
  rows: readonly CanvasViewportRow[];
}

export interface CanvasViewportPanUpdate {
  reset?: boolean;
  reveal?: { x: number; width: number };
}

export interface CanvasViewportElements {
  canvas: HTMLCanvasElement;
  accessibleText: HTMLSpanElement;
}

export interface CanvasViewportStyle {
  font: string;
  fontSize: number;
  lineHeight: number;
  inlinePadding: number;
  underlineOffset: number;
  underlineThickness: number;
  textColor: string;
  linkColor: string;
  focusForeground: string;
  focusBackground: string;
}

export interface CanvasViewportContext {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textBaseline: CanvasTextBaseline;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clearRect(x: number, y: number, width: number, height: number): void;
  fillRect(x: number, y: number, width: number, height: number): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  measureText(text: string): Pick<TextMetrics, 'width'>;
}

interface ResizeSubscription {
  disconnect(): void;
}

export interface CanvasViewportRendererOptions {
  onSelectionChange?: (name: string) => void;
  context?: CanvasViewportContext | null;
  getPixelRatio?: () => number;
  getSize?: () => { width: number; height: number };
  getStyle?: () => CanvasViewportStyle;
  observeResize?: (redraw: () => void) => ResizeSubscription;
}

export interface CanvasPointerGeometry {
  bounds: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
  backingWidth: number;
  backingHeight: number;
  pixelRatio: number;
  columnWidth: number;
  lineHeight: number;
  inlinePadding: number;
  panOffset: number;
}

export interface EngineClickCoordinates {
  x: number;
  y: number;
}

const CANVAS_CLASS = 'viewport-canvas';
const ACCESSIBLE_TEXT_CLASS = 'viewport-accessible-text';

export const ensureCanvasViewportElements = (viewport: HTMLElement): CanvasViewportElements => {
  let canvas = viewport.querySelector<HTMLCanvasElement>(`.${CANVAS_CLASS}`);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = CANVAS_CLASS;
    canvas.setAttribute('aria-hidden', 'true');
    viewport.prepend(canvas);
  }

  let accessibleText = viewport.querySelector<HTMLSpanElement>(`.${ACCESSIBLE_TEXT_CLASS}`);
  if (!accessibleText) {
    accessibleText = document.createElement('span');
    accessibleText.className = `visually-hidden ${ACCESSIBLE_TEXT_CLASS}`;
    accessibleText.setAttribute('data-canvas-text-fallback', '');
    viewport.append(accessibleText);
  }

  return { canvas, accessibleText };
};

export const canvasFrameFromRenderList = (renderList: RenderList): CanvasViewportFrame => {
  const rows = new Map<number, CanvasViewportSegment[]>();
  for (const command of renderList.draw) {
    const segments = rows.get(command.y) ?? [];
    segments.push(
      command.type === 'link'
        ? { type: 'focusable', x: command.x, text: command.text, focused: command.focused }
        : { type: 'text', x: command.x, text: command.text }
    );
    rows.set(command.y, segments);
  }

  return {
    rows: Array.from(rows, ([index, segments]) => ({ index, segments })).sort(
      (left, right) => left.index - right.index
    )
  };
};

export class CanvasViewportRenderer {
  private readonly context: CanvasViewportContext | null;
  private readonly getPixelRatio: () => number;
  private readonly getSize: () => { width: number; height: number };
  private readonly getStyle: () => CanvasViewportStyle;
  private readonly resizeSubscription: ResizeSubscription | undefined;
  private readonly panLabel = document.createElement('label');
  private readonly panInput = document.createElement('input');
  private lastFrame: CanvasViewportFrame | null = null;
  private panOffset = 0;
  private selectedName = '';
  private selectedLink: string | undefined;
  private pointerGeometry: Omit<CanvasPointerGeometry, 'bounds' | 'panOffset'> | null = null;

  private readonly handlePanInput = (): void => {
    if (this.lastFrame) {
      this.panOffset = this.panInput.valueAsNumber;
      this.paint(this.lastFrame.rows);
    }
  };

  constructor(
    private readonly viewport: HTMLElement,
    private readonly elements: CanvasViewportElements,
    private readonly options: CanvasViewportRendererOptions = {}
  ) {
    this.context =
      options.context === undefined ? getCanvasContext(elements.canvas) : options.context;
    this.getPixelRatio = options.getPixelRatio ?? (() => window.devicePixelRatio || 1);
    this.getSize = options.getSize ?? (() => measureViewport(viewport));
    this.getStyle = options.getStyle ?? (() => readViewportStyle(viewport));
    this.panLabel.className = 'viewport-horizontal-pan';
    this.panLabel.hidden = true;
    this.panInput.type = 'range';
    this.panInput.min = '0';
    this.panInput.step = 'any';
    this.panInput.addEventListener('input', this.handlePanInput);
    this.panLabel.append('Horizontal pan', this.panInput);
    viewport.after(this.panLabel);
    const observeResize = options.observeResize ?? defaultResizeObserver(viewport);
    this.resizeSubscription = observeResize?.(() => {
      if (this.lastFrame) {
        this.paint(this.lastFrame.rows);
      }
    });
  }

  render(frame: CanvasViewportFrame, panUpdate: CanvasViewportPanUpdate = {}): void {
    const rows = [...frame.rows].sort((left, right) => left.index - right.index);
    this.lastFrame = { rows };
    this.renderAccessibleRows(rows);
    if (panUpdate.reset) {
      this.panOffset = 0;
    }
    this.paint(rows, panUpdate.reveal);
  }

  private renderAccessibleRows(rows: readonly CanvasViewportRow[]): void {
    const content = document.createDocumentFragment();
    const links = new Map<string, HTMLAnchorElement>();
    let current: HTMLAnchorElement | undefined;
    for (const [index, row] of rows.entries()) {
      if (index) content.append('\n');
      for (const segment of row.segments) {
        if (segment.targetKind !== 'link' || !segment.focusId) {
          content.append(segment.text);
          continue;
        }
        let link = links.get(segment.focusId);
        if (!link) {
          link = document.createElement('a');
          link.href = '#';
          link.tabIndex = -1;
          link.dataset.focusId = segment.focusId;
          links.set(segment.focusId, link);
          content.append(link);
        }
        link.append(segment.text);
        if (segment.focused) {
          link.setAttribute('aria-current', 'true');
          current = link;
        }
      }
    }
    this.elements.accessibleText.replaceChildren(content);
    const name = current?.textContent ?? '';
    if (current && (this.selectedLink !== current.dataset.focusId || this.selectedName !== name)) {
      this.options.onSelectionChange?.(name);
    }
    this.selectedLink = current?.dataset.focusId;
    this.selectedName = name;
  }

  private paint(
    rows: readonly CanvasViewportRow[],
    reveal?: CanvasViewportPanUpdate['reveal']
  ): void {
    const context = this.context;
    if (!context) {
      return;
    }

    const style = this.getStyle();
    const contentHeight =
      (rows.reduce((maxIndex, row) => Math.max(maxIndex, row.index), -1) + 1) * style.lineHeight;
    // Release the previous measured height before reading the viewport. This
    // lets a handset-scale decrease shrink the surface instead of allowing
    // the old inline canvas height to keep its parent artificially tall.
    this.elements.canvas.style.height = `${contentHeight}px`;
    const measuredSize = this.getSize();
    const cssWidth = positiveDimension(measuredSize.width, 320);
    const cssHeight = Math.max(positiveDimension(measuredSize.height, 400), contentHeight);
    const pixelRatio = positiveDimension(this.getPixelRatio(), 1);
    const backingWidth = Math.max(1, Math.round(cssWidth * pixelRatio));
    const backingHeight = Math.max(1, Math.round(cssHeight * pixelRatio));

    if (this.elements.canvas.width !== backingWidth) {
      this.elements.canvas.width = backingWidth;
    }
    if (this.elements.canvas.height !== backingHeight) {
      this.elements.canvas.height = backingHeight;
    }
    this.elements.canvas.style.height = `${cssHeight}px`;

    context.font = style.font;
    const columnWidth = measureColumnWidth(context, style);
    let contentRight = 0;
    const paintRows = rows.map((row) => {
      const segments = row.segments.map((segment) => {
        const x = style.inlinePadding + segment.x * columnWidth;
        const textWidth = context.measureText(segment.text).width;
        const logicalWidth = Array.from(segment.text).length * columnWidth;
        if (segment.text) {
          contentRight = Math.max(contentRight, x + logicalWidth + style.inlinePadding);
        }
        return { segment, x, textWidth, logicalWidth };
      });
      return { y: row.index * style.lineHeight, segments };
    });
    const maxPan = measuredSize.width > 0 ? Math.max(0, contentRight - cssWidth) : 0;
    if (reveal && maxPan > 0) {
      const left = reveal.x * columnWidth;
      const right = left + reveal.width * columnWidth;
      const visibleWidth = cssWidth - 2 * style.inlinePadding;
      if (left < this.panOffset || right - left > visibleWidth) {
        this.panOffset = left;
      } else if (right > this.panOffset + visibleWidth) {
        this.panOffset = right - visibleWidth;
      }
    }
    this.panOffset = Math.max(0, Math.min(this.panOffset, maxPan));
    this.panInput.max = String(maxPan);
    this.panInput.value = String(this.panOffset);
    if (maxPan === 0 && document.activeElement === this.panInput) {
      this.viewport.focus({ preventScroll: true });
    }
    this.panLabel.hidden = maxPan === 0;
    this.pointerGeometry = {
      backingWidth,
      backingHeight,
      pixelRatio,
      columnWidth,
      lineHeight: style.lineHeight,
      inlinePadding: style.inlinePadding
    };

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, backingWidth, backingHeight);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.textBaseline = 'top';

    for (const { y: rowY, segments } of paintRows) {
      for (const { segment, x, textWidth, logicalWidth } of segments) {
        const drawX = x - this.panOffset;
        const decorationWidth = Math.min(textWidth, logicalWidth);
        if (segment.type === 'focusable' && segment.focused) {
          context.fillStyle = style.focusBackground;
          context.fillRect(drawX, rowY, decorationWidth, style.lineHeight);
          context.fillStyle = style.focusForeground;
        } else {
          context.fillStyle = segment.type === 'focusable' ? style.linkColor : style.textColor;
        }
        if (textWidth > logicalWidth) {
          context.fillText(segment.text, drawX, rowY, logicalWidth);
        } else {
          context.fillText(segment.text, drawX, rowY);
        }
        if (segment.type === 'focusable' && !segment.focused) {
          context.fillRect(
            drawX,
            rowY + style.fontSize + style.underlineOffset,
            decorationWidth,
            style.underlineThickness
          );
        }
      }
    }
  }

  pointerToEngineCoordinates(clientX: number, clientY: number): EngineClickCoordinates | null {
    const canvas = this.elements.canvas;
    const geometry = this.pointerGeometry;
    if (!geometry) {
      return canvasPointerToEngineCoordinates(canvas, this.viewport, clientX, clientY);
    }
    return mapCanvasPointerToEngineCoordinates(clientX, clientY, {
      ...geometry,
      bounds: canvas.getBoundingClientRect(),
      panOffset: this.panOffset
    });
  }

  dispose(): void {
    this.resizeSubscription?.disconnect();
    this.panInput.removeEventListener('input', this.handlePanInput);
    this.panLabel.remove();
  }
}

export const mapCanvasPointerToEngineCoordinates = (
  clientX: number,
  clientY: number,
  geometry: CanvasPointerGeometry
): EngineClickCoordinates | null => {
  const {
    bounds,
    backingWidth,
    backingHeight,
    pixelRatio,
    columnWidth,
    lineHeight,
    inlinePadding,
    panOffset
  } = geometry;
  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY) ||
    bounds.width <= 0 ||
    bounds.height <= 0 ||
    backingWidth <= 0 ||
    backingHeight <= 0 ||
    pixelRatio <= 0 ||
    columnWidth <= 0 ||
    lineHeight <= 0
  ) {
    return null;
  }

  const localX = clientX - bounds.left;
  const localY = clientY - bounds.top;
  if (localX < 0 || localY < 0 || localX >= bounds.width || localY >= bounds.height) {
    return null;
  }

  // Pointer coordinates arrive in post-CSS-transform pixels. Convert through
  // the backing store and then remove the Canvas device-pixel transform so
  // the engine receives its host-neutral column/row grid.
  const drawX = (localX * backingWidth) / bounds.width / pixelRatio + panOffset;
  const drawY = (localY * backingHeight) / bounds.height / pixelRatio;
  if (drawX < inlinePadding) {
    return null;
  }
  return {
    x: Math.floor((drawX - inlinePadding) / columnWidth),
    y: Math.floor(drawY / lineHeight)
  };
};

const canvasPointerToEngineCoordinates = (
  canvas: HTMLCanvasElement,
  viewport: HTMLElement,
  clientX: number,
  clientY: number
): EngineClickCoordinates | null => {
  const context = getCanvasContext(canvas);
  if (!context) {
    return null;
  }
  const style = readViewportStyle(viewport);
  context.font = style.font;
  return mapCanvasPointerToEngineCoordinates(clientX, clientY, {
    bounds: canvas.getBoundingClientRect(),
    backingWidth: canvas.width,
    backingHeight: canvas.height,
    pixelRatio: positiveDimension(window.devicePixelRatio, 1),
    columnWidth: measureColumnWidth(context, style),
    lineHeight: style.lineHeight,
    inlinePadding: style.inlinePadding,
    panOffset: 0
  });
};

const measureColumnWidth = (context: CanvasViewportContext, style: CanvasViewportStyle): number =>
  positiveDimension(context.measureText('M').width, style.fontSize * 0.6);

const getCanvasContext = (canvas: HTMLCanvasElement): CanvasViewportContext | null => {
  // jsdom deliberately has no Canvas implementation. Avoid calling its
  // not-implemented getContext stub; deterministic unit tests inject a fake.
  if (typeof CanvasRenderingContext2D === 'undefined') {
    return null;
  }
  return canvas.getContext('2d');
};

const positiveDimension = (value: number, fallback: number): number =>
  Number.isFinite(value) && value > 0 ? value : fallback;

const measureViewport = (viewport: HTMLElement): { width: number; height: number } => {
  const bounds = viewport.getBoundingClientRect();
  return {
    width: viewport.clientWidth || bounds.width,
    height: viewport.clientHeight || bounds.height
  };
};

const defaultResizeObserver = (
  viewport: HTMLElement
): CanvasViewportRendererOptions['observeResize'] | undefined => {
  if (typeof ResizeObserver === 'undefined') {
    return undefined;
  }
  return (redraw) => {
    let pending: number | undefined;
    const observer = new ResizeObserver(() => {
      if (pending !== undefined) return;
      pending = requestAnimationFrame(() => {
        pending = undefined;
        redraw();
      });
    });
    observer.observe(viewport);
    return {
      disconnect() {
        observer.disconnect();
        if (pending !== undefined) cancelAnimationFrame(pending);
      }
    };
  };
};

const readViewportStyle = (viewport: HTMLElement): CanvasViewportStyle => {
  const computed = getComputedStyle(viewport);
  const rootComputed = getComputedStyle(document.documentElement);
  const fontSize = Number.parseFloat(computed.fontSize) || 14;
  const scale =
    Number.parseFloat(rootComputed.getPropertyValue('--handset-scale')) || fontSize / 14;
  const computedLineHeight = Number.parseFloat(computed.lineHeight);

  return {
    font: computed.font || `${fontSize}px ${computed.fontFamily || "'Courier New', monospace"}`,
    fontSize,
    lineHeight: computedLineHeight || fontSize * 1.25,
    inlinePadding: 3 * scale,
    underlineOffset: 1 * scale,
    underlineThickness: Math.max(1, scale),
    textColor: computed.color || '#415148',
    linkColor: resolveCssVariable(computed, '--color-lcd-link', '#2252a3'),
    focusForeground: resolveCssVariable(computed, '--lcd-focus-fg', '#e6e8a3'),
    focusBackground: resolveCssVariable(computed, '--lcd-focus-bg', '#415148')
  };
};

const resolveCssVariable = (
  computed: CSSStyleDeclaration,
  property: string,
  fallback: string
): string => {
  let value = computed.getPropertyValue(property).trim();
  const visited = new Set<string>();
  while (value.startsWith('var(')) {
    const match = value.match(/^var\(\s*(--[^,\s)]+)(?:\s*,\s*([^)]*))?\s*\)$/);
    if (!match) {
      return fallback;
    }
    const nextProperty = match[1];
    if (!nextProperty || visited.has(nextProperty)) {
      return fallback;
    }
    visited.add(nextProperty);
    value = computed.getPropertyValue(nextProperty).trim() || match[2]?.trim() || '';
  }
  return value || fallback;
};
