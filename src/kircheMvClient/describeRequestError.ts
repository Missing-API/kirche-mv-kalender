import { AxiosError } from "axios";

/** Short reason for logs and the error response, e.g. "HTTP 410" or "ETIMEDOUT". */
export const describeRequestError = (error: unknown): string => {
  const { response, code, message } = (error || {}) as Partial<AxiosError>;
  if (response?.status) return `HTTP ${response.status}`;
  return code || message || "unknown error";
};
