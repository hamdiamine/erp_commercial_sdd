import { AppError } from "./errors.js";

export const ALLOWED_PENALTY_VARIABLES = [
  "MONTANT_HT",
  "MONTANT_TTC",
  "NB_JOURS_RETARD",
  "TAUX_FIXE",
  "PLAFOND_PCT"
] as const;

export type PenaltyVariableName = (typeof ALLOWED_PENALTY_VARIABLES)[number];

export const ALLOWED_PENALTY_FUNCTIONS = ["MIN", "MAX", "ROUND"] as const;

export type PenaltyFunctionName = (typeof ALLOWED_PENALTY_FUNCTIONS)[number];

const ALLOWED_VAR_SET = new Set<string>(ALLOWED_PENALTY_VARIABLES);
const FUNCTION_ARITY: Record<PenaltyFunctionName, number> = {
  MIN: 2,
  MAX: 2,
  ROUND: 1
};

const MAX_EXPRESSION_LENGTH = 300;
const MAX_AST_DEPTH = 32;

// ============================================================================
// Exact Rational Arithmetic (BigInt, zero binary floating-point)
// ============================================================================

interface Rational {
  readonly num: bigint;
  readonly den: bigint; // always > 0n
}

function absBigInt(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = absBigInt(a);
  let y = absBigInt(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function makeRational(num: bigint, den: bigint): Rational {
  if (den === 0n) {
    throw new AppError(
      400,
      "ERR-PEN-DIV-ZERO",
      "Division par zéro détectée lors de l'évaluation de la formule"
    );
  }
  if (num === 0n) {
    return { num: 0n, den: 1n };
  }
  const sign = den < 0n ? -1n : 1n;
  const sNum = num * sign;
  const sDen = den * sign;
  const g = gcdBigInt(sNum, sDen);
  return { num: sNum / g, den: sDen / g };
}

export function decimalStringToRational(raw: string): Rational {
  const trimmed = raw.trim();
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) {
    throw new AppError(400, "ERR-PEN-001", `Nombre décimal invalide : "${raw}"`);
  }
  const sign = match[1] === "-" ? -1n : 1n;
  const intPart = match[2] ?? "0";
  const fracPart = match[3] ?? "";
  const scale = 10n ** BigInt(fracPart.length);
  const combined = BigInt(intPart + fracPart) * sign;
  return makeRational(combined, scale);
}

function addRational(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den + b.num * a.den, a.den * b.den);
}

function subRational(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den - b.num * a.den, a.den * b.den);
}

function mulRational(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.num, a.den * b.den);
}

function divRational(a: Rational, b: Rational): Rational {
  if (b.num === 0n) {
    throw new AppError(
      400,
      "ERR-PEN-DIV-ZERO",
      "Division par zéro détectée lors de l'évaluation de la formule"
    );
  }
  return makeRational(a.num * b.den, a.den * b.num);
}

function cmpRational(a: Rational, b: Rational): number {
  const lhs = a.num * b.den;
  const rhs = b.num * a.den;
  if (lhs < rhs) return -1;
  if (lhs > rhs) return 1;
  return 0;
}

/**
 * Half-Up rounding of a rational to an exact integer scaled by `scale` (e.g. 1n for integer, 1000n for millimes).
 */
function roundRationalHalfUp(value: Rational, scale: bigint): bigint {
  const scaledNum = value.num * scale;
  const den = value.den;
  const isNeg = scaledNum < 0n;
  const absNum = absBigInt(scaledNum);
  const quotient = absNum / den;
  const remainder = absNum % den;
  const roundedAbs = remainder * 2n >= den ? quotient + 1n : quotient;
  return isNeg ? -roundedAbs : roundedAbs;
}

export function formatMillimesToTndString(millimes: bigint): string {
  const isNeg = millimes < 0n;
  const absVal = absBigInt(millimes);
  const intPart = absVal / 1000n;
  const fracPart = (absVal % 1000n).toString().padStart(3, "0");
  return `${isNeg ? "-" : ""}${intPart.toString()}.${fracPart}`;
}

// ============================================================================
// Lexer (Tokenizer)
// ============================================================================

type TokenType =
  | "NUMBER"
  | "IDENT"
  | "PLUS"
  | "MINUS"
  | "STAR"
  | "SLASH"
  | "LPAREN"
  | "RPAREN"
  | "COMMA"
  | "EOF";

interface Token {
  readonly type: TokenType;
  readonly value: string;
  readonly pos: number;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i]!;
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      i += 1;
      continue;
    }

    if (ch >= "0" && ch <= "9") {
      const start = i;
      let hasDot = false;
      while (i < len) {
        const c = input[i]!;
        if (c >= "0" && c <= "9") {
          i += 1;
        } else if (c === "." && !hasDot) {
          hasDot = true;
          i += 1;
        } else {
          break;
        }
      }
      const raw = input.slice(start, i);
      if (raw.endsWith(".")) {
        throw new AppError(
          400,
          "ERR-PEN-001",
          `Nombre décimal incomplet à la position ${String(start)}`
        );
      }
      tokens.push({ type: "NUMBER", value: raw, pos: start });
      continue;
    }

    if ((ch >= "A" && ch <= "Z") || ch === "_") {
      const start = i;
      while (i < len) {
        const c = input[i]!;
        if ((c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_") {
          i += 1;
        } else {
          break;
        }
      }
      tokens.push({ type: "IDENT", value: input.slice(start, i), pos: start });
      continue;
    }

    switch (ch) {
      case "+":
        tokens.push({ type: "PLUS", value: ch, pos: i });
        i += 1;
        break;
      case "-":
        tokens.push({ type: "MINUS", value: ch, pos: i });
        i += 1;
        break;
      case "*":
        tokens.push({ type: "STAR", value: ch, pos: i });
        i += 1;
        break;
      case "/":
        tokens.push({ type: "SLASH", value: ch, pos: i });
        i += 1;
        break;
      case "(":
        tokens.push({ type: "LPAREN", value: ch, pos: i });
        i += 1;
        break;
      case ")":
        tokens.push({ type: "RPAREN", value: ch, pos: i });
        i += 1;
        break;
      case ",":
        tokens.push({ type: "COMMA", value: ch, pos: i });
        i += 1;
        break;
      default:
        throw new AppError(
          400,
          "ERR-PEN-001",
          `Caractère non autorisé "${ch}" à la position ${String(i)}`
        );
    }
  }

  tokens.push({ type: "EOF", value: "", pos: len });
  return tokens;
}

// ============================================================================
// Recursive Descent Parser (AST)
// ============================================================================

export type PenaltyAstNode =
  | { readonly kind: "number"; readonly value: Rational }
  | { readonly kind: "variable"; readonly name: PenaltyVariableName }
  | { readonly kind: "unary"; readonly op: "+" | "-"; readonly operand: PenaltyAstNode }
  | {
      readonly kind: "binary";
      readonly op: "+" | "-" | "*" | "/";
      readonly left: PenaltyAstNode;
      readonly right: PenaltyAstNode;
    }
  | {
      readonly kind: "call";
      readonly name: PenaltyFunctionName;
      readonly args: readonly PenaltyAstNode[];
    };

class PenaltyParser {
  private index = 0;

  constructor(private readonly tokens: readonly Token[]) {}

  private peek(): Token {
    return this.tokens[this.index] ?? { type: "EOF", value: "", pos: -1 };
  }

  private consume(): Token {
    const token = this.peek();
    this.index += 1;
    return token;
  }

  parse(): PenaltyAstNode {
    const node = this.parseExpression(0);
    const trailing = this.peek();
    if (trailing.type !== "EOF") {
      throw new AppError(
        400,
        "ERR-PEN-001",
        `Jeton inattendu "${trailing.value}" à la position ${String(trailing.pos)}`
      );
    }
    return node;
  }

  private parseExpression(depth: number): PenaltyAstNode {
    if (depth > MAX_AST_DEPTH) {
      throw new AppError(400, "ERR-PEN-001", "Profondeur maximale de la formule dépassée");
    }
    let left = this.parseTerm(depth + 1);
    while (this.peek().type === "PLUS" || this.peek().type === "MINUS") {
      const opToken = this.consume();
      const right = this.parseTerm(depth + 1);
      left = {
        kind: "binary",
        op: opToken.type === "PLUS" ? "+" : "-",
        left,
        right
      };
    }
    return left;
  }

  private parseTerm(depth: number): PenaltyAstNode {
    let left = this.parseUnary(depth + 1);
    while (this.peek().type === "STAR" || this.peek().type === "SLASH") {
      const opToken = this.consume();
      const right = this.parseUnary(depth + 1);
      left = {
        kind: "binary",
        op: opToken.type === "STAR" ? "*" : "/",
        left,
        right
      };
    }
    return left;
  }

  private parseUnary(depth: number): PenaltyAstNode {
    if (depth > MAX_AST_DEPTH) {
      throw new AppError(400, "ERR-PEN-001", "Profondeur maximale de la formule dépassée");
    }
    if (this.peek().type === "PLUS" || this.peek().type === "MINUS") {
      const opToken = this.consume();
      const operand = this.parseUnary(depth + 1);
      return {
        kind: "unary",
        op: opToken.type === "PLUS" ? "+" : "-",
        operand
      };
    }
    return this.parsePrimary(depth + 1);
  }

  private parsePrimary(depth: number): PenaltyAstNode {
    const token = this.peek();

    if (token.type === "NUMBER") {
      this.consume();
      return {
        kind: "number",
        value: decimalStringToRational(token.value)
      };
    }

    if (token.type === "IDENT") {
      this.consume();
      if (this.peek().type === "LPAREN") {
        // Function call
        if (!(token.value in FUNCTION_ARITY)) {
          throw new AppError(
            400,
            "ERR-PEN-001",
            `Fonction non autorisée : "${token.value}"`
          );
        }
        const fnName = token.value as PenaltyFunctionName;
        this.consume(); // '('
        const args: PenaltyAstNode[] = [];
        if (this.peek().type !== "RPAREN") {
          args.push(this.parseExpression(depth + 1));
          while (this.peek().type === "COMMA") {
            this.consume();
            args.push(this.parseExpression(depth + 1));
          }
        }
        if (this.peek().type !== "RPAREN") {
          throw new AppError(
            400,
            "ERR-PEN-001",
            `Parenthèse fermante attendue pour la fonction "${fnName}"`
          );
        }
        this.consume(); // ')'
        const expectedArity = FUNCTION_ARITY[fnName];
        if (args.length !== expectedArity) {
          throw new AppError(
            400,
            "ERR-PEN-001",
            `La fonction "${fnName}" attend exactement ${String(expectedArity)} argument(s)`
          );
        }
        return { kind: "call", name: fnName, args };
      }

      // Variable
      if (!ALLOWED_VAR_SET.has(token.value)) {
        throw new AppError(
          400,
          "ERR-PEN-001",
          `Variable non autorisée : "${token.value}"`
        );
      }
      return { kind: "variable", name: token.value as PenaltyVariableName };
    }

    if (token.type === "LPAREN") {
      this.consume();
      const expr = this.parseExpression(depth + 1);
      if (this.peek().type !== "RPAREN") {
        throw new AppError(400, "ERR-PEN-001", "Parenthèse fermante attendue");
      }
      this.consume();
      return expr;
    }

    throw new AppError(
      400,
      "ERR-PEN-001",
      `Expression invalide à la position ${String(token.pos)}`
    );
  }
}

export function parsePenaltyExpression(expression: string): PenaltyAstNode {
  const trimmed = expression.trim();
  if (trimmed.length === 0) {
    throw new AppError(400, "ERR-PEN-001", "L'expression de la formule ne peut pas être vide");
  }
  if (trimmed.length > MAX_EXPRESSION_LENGTH) {
    throw new AppError(
      400,
      "ERR-PEN-001",
      `L'expression dépasse la longueur maximale autorisée (${String(MAX_EXPRESSION_LENGTH)} caractères)`
    );
  }
  const tokens = tokenize(trimmed);
  const parser = new PenaltyParser(tokens);
  return parser.parse();
}

// ============================================================================
// AST Evaluator
// ============================================================================

function evaluateNode(
  node: PenaltyAstNode,
  env: Record<PenaltyVariableName, Rational>
): Rational {
  switch (node.kind) {
    case "number":
      return node.value;
    case "variable":
      return env[node.name];
    case "unary": {
      const val = evaluateNode(node.operand, env);
      return node.op === "-" ? { num: -val.num, den: val.den } : val;
    }
    case "binary": {
      const left = evaluateNode(node.left, env);
      const right = evaluateNode(node.right, env);
      switch (node.op) {
        case "+":
          return addRational(left, right);
        case "-":
          return subRational(left, right);
        case "*":
          return mulRational(left, right);
        case "/":
          return divRational(left, right);
      }
      break;
    }
    case "call": {
      if (node.name === "MIN") {
        const a = evaluateNode(node.args[0]!, env);
        const b = evaluateNode(node.args[1]!, env);
        return cmpRational(a, b) <= 0 ? a : b;
      }
      if (node.name === "MAX") {
        const a = evaluateNode(node.args[0]!, env);
        const b = evaluateNode(node.args[1]!, env);
        return cmpRational(a, b) >= 0 ? a : b;
      }
      // ROUND(x) -> nearest integer Half-Up
      const x = evaluateNode(node.args[0]!, env);
      return { num: roundRationalHalfUp(x, 1n), den: 1n };
    }
  }
  throw new AppError(400, "ERR-PEN-001", "Nœud AST non supporté");
}

export interface PenaltyEvaluationInput {
  expression: string;
  montantHtTnd: string;
  montantTtcTnd?: string | undefined;
  nbJoursRetard: number;
  tauxFixePct?: number | string | undefined;
  plafondPct?: number | string | undefined;
  joursFranchise?: number | undefined;
}

export interface PenaltyEvaluationResult {
  penalite_tnd: string;
  nb_jours_retard_effectif: number;
}

export function evaluatePenaltyExpression(input: PenaltyEvaluationInput): PenaltyEvaluationResult {
  const ast = parsePenaltyExpression(input.expression);
  const joursFranchise = input.joursFranchise ?? 0;
  const nbJoursRetardEffectif = Math.max(0, input.nbJoursRetard - joursFranchise);

  const env: Record<PenaltyVariableName, Rational> = {
    MONTANT_HT: decimalStringToRational(input.montantHtTnd),
    MONTANT_TTC: decimalStringToRational(input.montantTtcTnd ?? input.montantHtTnd),
    NB_JOURS_RETARD: { num: BigInt(nbJoursRetardEffectif), den: 1n },
    TAUX_FIXE: decimalStringToRational(String(input.tauxFixePct ?? 0.1)),
    PLAFOND_PCT: decimalStringToRational(String(input.plafondPct ?? 5))
  };

  const rawResult = evaluateNode(ast, env);
  const roundedMillimes = roundRationalHalfUp(rawResult, 1000n);
  const clampedMillimes = roundedMillimes < 0n ? 0n : roundedMillimes;

  return {
    penalite_tnd: formatMillimesToTndString(clampedMillimes),
    nb_jours_retard_effectif: nbJoursRetardEffectif
  };
}
