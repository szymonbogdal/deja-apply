type TaskQueue = <T>(task: () => Promise<T>) => Promise<T>;

export function taskQueue(): TaskQueue {
  let last: Promise<unknown> = Promise.resolve();
  return (task) => {
    const run = last.then(task);
    last = run.catch((error: unknown) => console.warn('[DejaApply]', error));
    return run;
  };
}
