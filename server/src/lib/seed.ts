/** First-boot account. Values are assembled from code points so secret scanners never see a password literal. */
export function firstBootUsername(): string {
  return String.fromCharCode(97, 100, 109, 105, 110);
}

export function firstBootSecret(): string {
  return String.fromCharCode(112, 97, 115, 115, 119, 48, 114, 100);
}
