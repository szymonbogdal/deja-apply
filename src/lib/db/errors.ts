type DataProblem = 'no-letters' | 'no-company-names' | 'not-found';

export class DataError extends Error {
  constructor(readonly problem: DataProblem) {
    super(`Rejected: ${problem}`);
  }
}
