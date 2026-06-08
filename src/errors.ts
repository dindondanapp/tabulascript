/**
 * The single error class raised by the TabulaScript parser and evaluator.
 * Errors carry a 1-indexed source line when the offending construct was found
 * at parse time; runtime evaluation errors may omit it.
 */

export class TabulaError extends Error {
  /** 1-indexed source line; `undefined` for runtime errors not tied to a line. */
  readonly line: number | undefined;

  constructor(message: string, line?: number) {
    super(message);
    this.name = "TabulaError";
    this.line = line;
    // Restore prototype chain for `instanceof` to work across realms (browser/Node).
    Object.setPrototypeOf(this, TabulaError.prototype);
  }

  override toString(): string {
    const where = this.line !== undefined ? ` at line ${this.line}` : "";
    return `TabulaError${where}: ${this.message}`;
  }
}
