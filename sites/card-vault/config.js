/* Max's Card Vault settings, shared by the vault and the "Add your binder" page. */
window.VAULT_CFG = {
  // The Max's World server: checks friends' secret animals and passes their photos on to the Card Mailbox.
  vaultUrl: "https://maxsworld.r-rolfe.workers.dev",
  // The Card Mailbox itself (Cloudflare Worker). Pages don't send to it directly anymore.
  mailboxUrl: "https://max-card-mailbox.r-rolfe.workers.dev",
  // When the hourly Card Robot runs (Pacific time): minute past the hour, first and last hour.
  robotMinute: 17,
  robotFirstHour: 7,
  robotLastHour: 21,
  maxPhotos: 300,     // per send (friends can always send more pages later)
  pagesPerHour: 40    // about how many photos the Card Robot finishes per hourly run
};

/* Milliseconds until the Card Robot's next check. */
window.nextRobotMs = function (now) {
  var cfg = window.VAULT_CFG, d = now || new Date(), h, m;
  try {
    var s = d.toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit' });
    var x = s.match(/(\d+):(\d+)/); h = (+x[1]) % 24; m = +x[2];
  } catch (e) { // very old browsers: assume Pacific Standard Time
    var u = new Date(d.getTime() - 8 * 3600e3); h = u.getUTCHours(); m = u.getUTCMinutes();
  }
  var M = cfg.robotMinute || 0, sec = d.getSeconds();
  for (var k = 0; k <= 48; k++) {
    var H = (h + k) % 24;
    if (k === 0 && m >= M) continue;
    if (H >= cfg.robotFirstHour && H <= cfg.robotLastHour) return ((k * 60 + M - m) * 60 - sec) * 1000;
  }
  return 3600e3;
};

/* "23:41", "1 hr 5 min", or "at 7:00 AM" when the robot is asleep for the night. */
window.robotWhen = function (ms) {
  var min = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60;
  if (ms > 3 * 3600e3) return 'at ' + window.VAULT_CFG.robotFirstHour + ':' + ('0' + (window.VAULT_CFG.robotMinute || 0)).slice(-2) + ' AM';
  if (min >= 60) return 'in ' + Math.floor(min / 60) + ' hr ' + (min % 60) + ' min';
  return 'in ' + min + ':' + ('0' + s).slice(-2);
};
