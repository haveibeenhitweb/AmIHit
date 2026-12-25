/** What to do, in the order to do it. Never links to a login page. */
export const ACTIONS: Record<string, string> = {
  'check-email': 'Look up your email address at Have I Been Pwned to see whether you were in this leak.',
  'change-password': 'Change your password for this account, and anywhere else you used the same one. Open the app or type the address yourself.',
  'two-step': 'Turn on two-step login if it is available.',
  'watch-scams': 'Expect fake calls, texts and emails that mention this. Real companies will not ask for your password or a login code.',
  'check-bank': 'Check recent payments. If something looks wrong, contact your bank through its app or the number on your card.',
  'freeze-credit': 'If your ID or tax number may be exposed, consider a credit freeze or fraud alert.',
  'update-now': 'If you use this product, install the latest update now. At work, tell whoever looks after your IT.',
  'expect-disruption': 'Services may be slow or unavailable. Check the organisation\u2019s own site for updates before you travel or pay.',
  'tell-it': 'If your workplace uses this supplier, ask your IT team whether you are affected.',
  'avoid-download': 'Do not install or update from links in messages. Go to the official site or app store.',
  'read-official': 'Read the official notice linked below for the exact advice.',
};
/** Steps that need another site get one link, to a fixed address. */
export const ACTION_LINK: Record<string, [string, string]> = { 'check-email': ['Open Have I Been Pwned', 'https://haveibeenpwned.com/'] };
