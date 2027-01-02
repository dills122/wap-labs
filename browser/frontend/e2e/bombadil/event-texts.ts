// How the suites know a message that came of nothing the user did: the check of the gateway, which finishes
// when it likes. Like retired-names.ts, it imports nothing, so that the copy test
// (src/app/waves-copy.test.ts) can hold it to the catalog.
export const gatewayAnswered = (url: string) => `WAP gateway answered at ${url}.`;
export const EVENT = /^WAP gateway (?:answered|not verified) at /;
