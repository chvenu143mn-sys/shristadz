export function withTimeout<T>(promise: PromiseLike<T>, ms: number, message?: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(message ?? `Timed out after ${ms}ms`));
    }, ms);
    if (typeof (timer as unknown as { unref?: unknown }).unref === "function") {
      (timer as unknown as { unref: () => void }).unref();
    }
  });
  return Promise.race([Promise.resolve(promise), timeout]).then(
    (value) => {
      if (timer !== undefined) clearTimeout(timer);
      return value as T;
    },
    (error) => {
      if (timer !== undefined) clearTimeout(timer);
      throw error;
    }
  );
}
