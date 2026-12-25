/* Max's Card Vault settings, shared by the vault and the "Add your binder" page. */
window.VAULT_CFG = {
  // The Max's World server: checks friends' secret animals and passes their photos on to the Card Mailbox.
  vaultUrl: "https://maxsworld.r-rolfe.workers.dev",
  // The Card Mailbox itself (Cloudflare Worker). Pages don't send to it directly anymore.
  mailboxUrl: "https://max-card-mailbox.r-rolfe.workers.dev",
  // The Card Robot starts by itself as soon as all of an upload's photos arrive (any time of day).
  // Max adds his own new cards on the same page under this name; they go into Max's binder.
  maxSlug: "max-r",
  maxPhotos: 300      // per send (friends can always send more pages later)
};

/* About how many minutes the Card Robot needs for n photos. It does 5 photos at a time. */
window.robotMinutes = function (n) { return 3 + 6 * Math.ceil(n / 5); };

/* What the Card Robot is up to after photos are sent (it starts right away now). */
window.robotSoon = function () {
  return { big: 'Right away!', note: 'The Card Robot starts on your binder as soon as all your photos arrive.' };
};
