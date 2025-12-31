export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function toChecksumAddress(address: string): string {
  // Placeholder: return input. Replace with real checksum logic if needed.
  return address;
}

export default {
  sleep,
  toChecksumAddress,
};
