interface ImportMetaEnv {
  /** Feedback Worker endpoint; feedback is disabled when unset. */
  readonly VITE_FEEDBACK_URL?: string;
  /** Public Turnstile site key for the feedback form. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}

/** Short git commit of the build, or "dev". */
declare const __APP_VERSION__: string;
