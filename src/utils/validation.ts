export function isAddress(address: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(address);
}

export default {
  isAddress,
};
