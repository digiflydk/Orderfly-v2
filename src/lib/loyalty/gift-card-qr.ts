// QR payload of a gift card: the prefix plus its 64-hex token. Safe for client and server code.
export const GIFT_QR_PREFIX = 'gavekort:';
export const GIFT_QR = /^gavekort:([a-f0-9]{64})$/;
export const GIFT_CODE = /^GK-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
