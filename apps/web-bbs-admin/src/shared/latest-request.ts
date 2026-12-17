export function createLatestRequest() {
  let sequence = 0;

  return {
    begin() {
      sequence += 1;
      return sequence;
    },
    isCurrent(requestID: number) {
      return requestID === sequence;
    },
    invalidate() {
      sequence += 1;
    },
  };
}
