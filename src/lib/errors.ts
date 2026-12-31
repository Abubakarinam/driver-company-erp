import type { ErrorKey } from "@/i18n";

/** A mistake the person can fix. The key is translated before it is shown. */
export class UserError extends Error {
  constructor(
    public key: ErrorKey,
    public vars: Record<string, string | number> = {},
  ) {
    super(key);
    this.name = "UserError";
  }
}
