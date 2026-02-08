class TerminalBuffer {
  constructor(cols = 80, rows = 24) {
    this.cols = cols;
    this.rows = rows;
    this.scrollback = [];
    this.buffer = this._makeBuffer(rows, cols);
    this.cursorRow = 0;
    this.cursorCol = 0;
    this.dirtyRows = new Set();
    this.state = "text";
    this.csi = "";
    this.osc = "";
    this.oscEsc = false;
  }

  _makeBuffer(rows, cols) {
    const buf = [];
    for (let r = 0; r < rows; r += 1) {
      const line = new Array(cols);
      line.fill(" ");
      buf.push(line);
    }
    return buf;
  }

  _blankLine() {
    const line = new Array(this.cols);
    line.fill(" ");
    return line;
  }

  _rtrim(str) {
    return str.replace(/\s+$/, "");
  }

  resize(cols, rows) {
    const nextCols = Math.max(1, cols || this.cols);
    const nextRows = Math.max(1, rows || this.rows);
    if (nextCols !== this.cols) {
      for (const line of this.buffer) {
        if (line.length < nextCols) {
          line.push(...new Array(nextCols - line.length).fill(" "));
        } else if (line.length > nextCols) {
          line.length = nextCols;
        }
      }
      this.cols = nextCols;
      if (this.cursorCol >= this.cols) this.cursorCol = this.cols - 1;
    }
    if (nextRows !== this.rows) {
      if (nextRows < this.rows) {
        const drop = this.rows - nextRows;
        for (let i = 0; i < drop; i += 1) {
          this.scrollback.push(this._rtrim(this.buffer[i].join("")));
        }
        this.buffer = this.buffer.slice(drop);
        this.cursorRow = Math.max(0, this.cursorRow - drop);
      } else {
        for (let i = 0; i < nextRows - this.rows; i += 1) {
          this.buffer.push(this._blankLine());
        }
      }
      this.rows = nextRows;
      if (this.cursorRow >= this.rows) this.cursorRow = this.rows - 1;
    }
    for (let r = 0; r < this.rows; r += 1) {
      this.dirtyRows.add(r);
    }
  }

  _scrollUp(lines = 1) {
    for (let i = 0; i < lines; i += 1) {
      const removed = this.buffer.shift();
      if (removed) this.scrollback.push(this._rtrim(removed.join("")));
      this.buffer.push(this._blankLine());
    }
    for (let r = 0; r < this.rows; r += 1) {
      this.dirtyRows.add(r);
    }
  }

  _newline() {
    this.cursorRow += 1;
    if (this.cursorRow >= this.rows) {
      this._scrollUp(1);
      this.cursorRow = this.rows - 1;
    }
  }

  _putChar(ch) {
    if (this.cursorCol >= this.cols) {
      this._newline();
      this.cursorCol = 0;
    }
    this.buffer[this.cursorRow][this.cursorCol] = ch;
    this.dirtyRows.add(this.cursorRow);
    this.cursorCol += 1;
    if (this.cursorCol > this.cols) {
      this.cursorCol = this.cols;
    }
  }

  _eraseInLine(mode = 0) {
    const line = this.buffer[this.cursorRow];
    if (!line) return;
    if (mode === 2) {
      line.fill(" ");
      this.dirtyRows.add(this.cursorRow);
      return;
    }
    if (mode === 1) {
      for (let i = 0; i <= this.cursorCol; i += 1) line[i] = " ";
      this.dirtyRows.add(this.cursorRow);
      return;
    }
    for (let i = this.cursorCol; i < this.cols; i += 1) line[i] = " ";
    this.dirtyRows.add(this.cursorRow);
  }

  _eraseInDisplay(mode = 0) {
    if (mode === 2) {
      for (let r = 0; r < this.rows; r += 1) {
        this.buffer[r].fill(" ");
        this.dirtyRows.add(r);
      }
      return;
    }
    if (mode === 1) {
      for (let r = 0; r < this.cursorRow; r += 1) {
        this.buffer[r].fill(" ");
        this.dirtyRows.add(r);
      }
      this._eraseInLine(1);
      return;
    }
    this._eraseInLine(0);
    for (let r = this.cursorRow + 1; r < this.rows; r += 1) {
      this.buffer[r].fill(" ");
      this.dirtyRows.add(r);
    }
  }

  _handleCsi(sequence) {
    const code = sequence.slice(-1);
    const params = sequence.slice(0, -1).replace(/^\?/, "");
    const parts = params.length ? params.split(";") : [];
    const nums = parts.map((p) => (p === "" ? NaN : Number(p)));
    const n1 = Number.isFinite(nums[0]) ? nums[0] : 1;
    const n2 = Number.isFinite(nums[1]) ? nums[1] : 1;
    switch (code) {
      case "A":
        this.cursorRow = Math.max(0, this.cursorRow - n1);
        break;
      case "B":
        this.cursorRow = Math.min(this.rows - 1, this.cursorRow + n1);
        break;
      case "C":
        this.cursorCol = Math.min(this.cols - 1, this.cursorCol + n1);
        break;
      case "D":
        this.cursorCol = Math.max(0, this.cursorCol - n1);
        break;
      case "G":
        this.cursorCol = Math.min(this.cols - 1, Math.max(0, n1 - 1));
        break;
      case "H":
      case "f":
        this.cursorRow = Math.min(this.rows - 1, Math.max(0, n1 - 1));
        this.cursorCol = Math.min(this.cols - 1, Math.max(0, n2 - 1));
        break;
      case "J":
        this._eraseInDisplay(Number.isFinite(nums[0]) ? nums[0] : 0);
        break;
      case "K":
        this._eraseInLine(Number.isFinite(nums[0]) ? nums[0] : 0);
        break;
      case "m":
      default:
        break;
    }
  }

  write(data = "") {
    for (const ch of String(data)) {
      if (this.state === "text") {
        if (ch === "\u001b") {
          this.state = "escape";
          continue;
        }
        if (ch === "\r") {
          this.cursorCol = 0;
          continue;
        }
        if (ch === "\n") {
          this._newline();
          continue;
        }
        if (ch === "\b") {
          this.cursorCol = Math.max(0, this.cursorCol - 1);
          continue;
        }
        if (ch === "\t") {
          const nextTab = Math.floor(this.cursorCol / 8 + 1) * 8;
          this.cursorCol = Math.min(this.cols - 1, nextTab);
          continue;
        }
        if (ch < " ") {
          continue;
        }
        this._putChar(ch);
        continue;
      }

      if (this.state === "escape") {
        if (ch === "[") {
          this.state = "csi";
          this.csi = "";
          continue;
        }
        if (ch === "]") {
          this.state = "osc";
          this.osc = "";
          this.oscEsc = false;
          continue;
        }
        if (ch === "E") {
          this.cursorCol = 0;
          this._newline();
        } else if (ch === "D") {
          this._newline();
        } else if (ch === "M") {
          this.cursorRow = Math.max(0, this.cursorRow - 1);
        }
        this.state = "text";
        continue;
      }

      if (this.state === "csi") {
        this.csi += ch;
        if (/[A-Za-z~]$/.test(ch)) {
          this._handleCsi(this.csi);
          this.csi = "";
          this.state = "text";
        }
        continue;
      }

      if (this.state === "osc") {
        if (this.oscEsc) {
          if (ch === "\\") {
            this.state = "text";
            this.oscEsc = false;
            continue;
          }
          this.oscEsc = false;
        }
        if (ch === "\u0007") {
          this.state = "text";
          continue;
        }
        if (ch === "\u001b") {
          this.oscEsc = true;
          continue;
        }
        this.osc += ch;
      }
    }
  }

  getLines({ includeScrollback = true } = {}) {
    const lines = [];
    if (includeScrollback && this.scrollback.length) {
      lines.push(...this.scrollback);
    }
    for (const row of this.buffer) {
      lines.push(this._rtrim(row.join("")));
    }
    return lines;
  }

  getRow(row) {
    const line = this.buffer[row];
    if (!line) return "";
    return this._rtrim(line.join(""));
  }

  consumeDirtyLines() {
    if (!this.dirtyRows.size) return [];
    const rows = Array.from(this.dirtyRows).sort((a, b) => a - b);
    this.dirtyRows.clear();
    const out = [];
    for (const r of rows) {
      const line = this.buffer[r];
      if (line) out.push({ row: r, text: this._rtrim(line.join("")) });
    }
    return out;
  }
}

module.exports = {
  TerminalBuffer,
};
