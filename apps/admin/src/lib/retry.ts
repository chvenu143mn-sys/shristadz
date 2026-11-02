export interface RetryOptions {
  maxRetries: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffFactor: number;
  jitter: boolean;
  retryableErrors?: Set<string>;
}

export interface RetryResult<T> {
  result: T;
  attempt: number;
  totalTimeMs: number;
  errors: Error[];
}

const defaultOptions: RetryOptions = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  backoffFactor: 2,
  jitter: true,
  retryableErrors: new Set(["ETIMEDOUT", "ECONNREFUSED", "ECONNRESET", "ENOTFOUND"]),
};

export function exponentialBackoff(options: Partial<RetryOptions> = {}): RetryOptions {
  return { ...defaultOptions, ...options };
}

export async function retry<T>(
  operation: () => Promise<T>,
  options: Partial<RetryOptions> = {}
): Promise<RetryResult<T>> {
  const opts = exponentialBackoff(options);
  const errors: Error[] = [];
  let lastError: Error | undefined;
  let delay = opts.initialDelayMs;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      const start = Date.now();
      const result = await operation();
      const totalTime = Date.now() - start;
      
      if (errors.length > 0) {
        console.warn(`[retry] Operation succeeded on attempt ${attempt + 1} after ${totalTime}ms`);
      }
      
      return {
        result,
        attempt: attempt + 1,
        totalTimeMs: totalTime,
        errors,
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      lastError = err;
      errors.push(err);

      if (attempt < opts.maxRetries && isRetryable(err, opts.retryableErrors)) {
        const jitter = opts.jitter ? Math.random() * 0.3 + 0.85 : 1;
        const actualDelay = Math.min(delay * jitter, opts.maxDelayMs);
        
        await sleep(actualDelay);
        delay = Math.min(delay * opts.backoffFactor, opts.maxDelayMs);
      } else if (attempt >= opts.maxRetries) {
        break;
      }
    }
  }

  throw lastError!;
}

function isRetryable(error: Error, retryableErrors: Set<string> | undefined): boolean {
  if (!retryableErrors) return true;
  
  const message = error.message.toLowerCase();
  return Array.from(retryableErrors).some((code) => 
    message.includes(code.toLowerCase()) || 
    error.name.toLowerCase().includes(code.toLowerCase())
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class RetryableOperation<T> {
  private errors: Error[] = [];
  private attempts = 0;

  constructor(
    private readonly operation: () => Promise<T>,
    private readonly options: Partial<RetryOptions> = {}
  ) {}

  async execute(): Promise<T> {
    const result = await retry(this.operation, this.options);
    this.errors = result.errors;
    this.attempts = result.attempt;
    return result.result;
  }

  get lastErrors(): Error[] {
    return this.errors;
  }

  get lastAttempt(): number {
    return this.attempts;
  }
}