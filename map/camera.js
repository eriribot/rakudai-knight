/* One sheet in drawing coordinates. Pins keep their screen size at every zoom. */
class AtlasCamera {
  constructor(viewport, plane, onScale) {
    this.view = viewport;
    this.plane = plane;
    this.onScale = onScale;
    this.width = 1000;
    this.height = 700;
    this.zoom = 1;
    this.cx = 500;
    this.cy = 350;
    this.pointers = new Map();
    this.frame = 0;
    this.scale = 0;
    this.dragged = false;
    new ResizeObserver(() => this.paint()).observe(viewport);
    viewport.addEventListener('wheel', event => {
      event.preventDefault();
      const p = this.local(event);
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
      this.setZoom(this.zoom * Math.exp(-delta * .0018), p);
    }, {passive:false});
    viewport.addEventListener('keydown', event => this.key(event));
    viewport.addEventListener('pointerdown', event => this.down(event));
    viewport.addEventListener('pointermove', event => this.move(event));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      viewport.addEventListener(type, event => {
        this.pointers.delete(event.pointerId);
        if (!this.pointers.size) viewport.classList.remove('dragging');
      });
    }
    viewport.addEventListener('click', event => {
      if (event.detail && this.dragged) {
        event.stopPropagation();
        event.preventDefault();
      }
    }, true);
  }
  base() {
    const compact = this.compactBounds && this.view.clientWidth < 560;
    const [width,height] = compact ? this.compactBounds : [this.width,this.height];
    return Math.min(this.view.clientWidth / width, this.view.clientHeight / height);
  }
  local(event) {
    const box = this.view.getBoundingClientRect();
    return {x:event.clientX - box.left, y:event.clientY - box.top};
  }
  reset(width = this.width, height = this.height) {
    this.width = width;
    this.height = height;
    this.plane.style.width = width + 'px';
    this.plane.style.height = height + 'px';
    this.zoom = 1;
    this.focus(width / 2, height / 2, 1);
  }
  focus(x, y, zoom = Math.max(this.zoom, 1.45)) {
    this.cx = x;
    this.cy = y;
    this.zoom = zoom;
    this.paint();
  }
  setZoom(zoom, point) {
    const previous = this.base() * this.zoom;
    this.zoom = Math.max(1, Math.min(5, zoom));
    if (point && previous) {
      const change = 1 / previous - 1 / (this.base() * this.zoom);
      this.cx += (point.x - this.view.clientWidth / 2) * change;
      this.cy += (point.y - this.view.clientHeight / 2) * change;
    }
    this.paint();
  }
  paint() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const w = this.view.clientWidth, h = this.view.clientHeight;
      const scale = this.base() * this.zoom;
      if (!scale) return;
      // Keep a little chart margin at the edge when exploring a zoomed sheet.
      const bound = (center, extent, visible) => {
        const margin = Math.min(extent / 2, visible * .4);
        return visible >= extent ? extent / 2 : Math.min(extent - margin, Math.max(margin, center));
      };
      this.cx = bound(this.cx, this.width, w / scale);
      this.cy = bound(this.cy, this.height, h / scale);
      this.plane.style.transform = `translate(${w / 2 - this.cx * scale}px,${h / 2 - this.cy * scale}px) scale(${scale})`;
      this.plane.style.setProperty('--inverse', 1 / scale);
      this.onScale(scale, this.zoom, scale !== this.scale);
      this.scale = scale;
    });
  }
  down(event) {
    if (event.button !== 0) return;
    if (!this.pointers.size) this.dragged = false;
    const point = this.local(event);
    this.pointers.set(event.pointerId, {...point, start:point});
    // Capture on the hit target so a tap on a pin keeps its native button click.
    event.target.setPointerCapture(event.pointerId);
  }
  move(event) {
    const old = this.pointers.get(event.pointerId);
    if (!old) return;
    const next = this.local(event);
    const other = Array.from(this.pointers).find(([key]) => key !== event.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(old.x - other.x, old.y - other.y);
      const after = Math.hypot(next.x - other.x, next.y - other.y);
      if (before > 0 && after > 0) {
        const midpoint = {x:(old.x + other.x) / 2, y:(old.y + other.y) / 2};
        this.setZoom(this.zoom * after / before, midpoint);
        this.pan((old.x - next.x) / 2, (old.y - next.y) / 2);
      }
      this.dragged = true;
    } else if (this.dragged || Math.hypot(next.x - old.start.x, next.y - old.start.y) >= 4) {
      const from = this.dragged ? old : old.start;
      this.pan(from.x - next.x, from.y - next.y);
      this.dragged = true;
    }
    this.pointers.set(event.pointerId, {...next,start:old.start});
    if (this.dragged) this.view.classList.add('dragging');
  }
  pan(dx, dy) {
    const scale = this.base() * this.zoom;
    if (!scale) return;
    this.cx += dx / scale;
    this.cy += dy / scale;
    this.paint();
  }
  key(event) {
    if (event.target !== this.view) return;
    const actions = {
      ArrowLeft:() => this.pan(-65,0), ArrowRight:() => this.pan(65,0),
      ArrowUp:() => this.pan(0,-65), ArrowDown:() => this.pan(0,65),
      '+':() => this.setZoom(this.zoom * 1.3), '=':() => this.setZoom(this.zoom * 1.3),
      '-':() => this.setZoom(this.zoom / 1.3), Home:() => this.reset()
    };
    if (actions[event.key]) {event.preventDefault(); actions[event.key]()}
  }
}
