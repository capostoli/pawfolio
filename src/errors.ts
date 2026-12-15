export type ErrorCode =
  | "not_found"
  | "conflict"
  | "invalid"
  | "forbidden"
  | "unauthorized"
  | "rate_limited";

const STATUS: Record<ErrorCode, number> = {
  not_found: 404,
  conflict: 409,
  invalid: 400,
  forbidden: 403,
  unauthorized: 401,
  rate_limited: 429,
};

export class DomainError extends Error {
  code: ErrorCode;
  status: number;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
    this.status = STATUS[code];
  }
}
