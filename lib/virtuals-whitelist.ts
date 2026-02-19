const VIRTUALS_WHITELIST: Record<string, string> = {
  "0xe2890629ef31b32132003c02b29a50a025deee8a": "Virtuals Protocol Sell Wall Wallet",
  "0xf8dd39c71a278fe9f4377d009d7627ef140f809e": "Virtuals Protocol Sell Execution Contract",
};

export function isVirtualsWhitelistedAddress(address: string): boolean {
  return address.toLowerCase() in VIRTUALS_WHITELIST;
}

export function getVirtualsLabel(address: string): string | null {
  return VIRTUALS_WHITELIST[address.toLowerCase()] || null;
}
