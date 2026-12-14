export type DisplayError = {
  message: string;
  technicalMessage?: string;
  code?: string;
};

export function reportError(context: string, error: unknown): DisplayError {
  // Keep full diagnostics in DevTools without exposing technical details to ordinary users.
  console.error(`[Serrano's] ${context}`, error);

  if (!navigator.onLine) {
    return {
      message: "You appear to be offline. Check your connection and try again.",
      technicalMessage: "Browser reports offline.",
    };
  }

  if (error && typeof error === "object") {
    const candidate = error as {
      message?: string;
      code?: string;
      hint?: string;
      details?: string;
      status?: number;
    };
    return {
      message:
        candidate.code === "invalid_credentials"
          ? "The email or password is incorrect."
          : "We could not complete that request. Please try again.",
      technicalMessage:
        [candidate.message, candidate.hint, candidate.details]
          .filter(Boolean)
          .join(" — ") || undefined,
      code:
        candidate.code ??
        (candidate.status ? String(candidate.status) : undefined),
    };
  }

  return { message: "An unexpected error occurred. Please try again." };
}
