/** Uniform grid using intrusive linked lists in typed arrays (no per-frame allocation). */
export class SpatialGrid {
  constructor() { this.head = new Int32Array(0); this.next = new Int32Array(0); this.cols = 1; this.rows = 1; this.cell = 16; }

  build(list, width, height, cell) {
    this.cell = cell;
    this.cols = Math.max(1, Math.ceil(width / cell));
    this.rows = Math.max(1, Math.ceil(height / cell));
    const n = this.cols * this.rows;
    if (this.head.length < n) this.head = new Int32Array(n);
    if (this.next.length < list.length) this.next = new Int32Array(Math.max(list.length, 1024));
    this.head.fill(-1, 0, n);
    for (let i = 0; i < list.length; i++) {
      const k = this.index(list[i].x, list[i].y);
      this.next[i] = this.head[k];
      this.head[k] = i;
    }
  }

  col(x) { return Math.min(this.cols - 1, Math.max(0, Math.floor(x / this.cell))); }
  row(y) { return Math.min(this.rows - 1, Math.max(0, Math.floor(y / this.cell))); }
  index(x, y) { return this.row(y) * this.cols + this.col(x); }

  /** Call fn(j) for every index stored in the 3x3 neighbourhood of (x, y). */
  neighbours(x, y, fn) {
    const c = this.col(x), r = this.row(y);
    for (let gy = Math.max(0, r - 1); gy <= Math.min(this.rows - 1, r + 1); gy++)
      for (let gx = Math.max(0, c - 1); gx <= Math.min(this.cols - 1, c + 1); gx++)
        for (let j = this.head[gy * this.cols + gx]; j !== -1; j = this.next[j]) fn(j);
  }
}
