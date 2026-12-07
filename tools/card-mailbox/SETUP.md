# Setting up the Card Mailbox (one time, about 10 minutes)

> **Since Dec 7:** the pages don't send to the mailbox directly. They send to the Max's World server (`tools/arcade-server`), which checks the friend's secret animal and passes the photos on through a Cloudflare service binding (`MAILBOX` in `wrangler.jsonc`). The mailbox code itself didn't change.

Friends upload binder photos on Max's Card Vault ("Add your binder"). A website on GitHub Pages can't save uploads by itself. This small, free Cloudflare "mailbox" receives the photos and puts them in a **private** GitHub repo, where the hourly Card Robot picks them up. It's easiest on a computer.

## 1. Make the private mailbox repo (2 min)

1. Go to https://github.com/new
2. **Repository name:** `maxsworld-inbox`
3. Choose **Private**.
4. Check **Add a README file**.
5. Click **Create repository**.

## 2. Make a key that can only write to that repo (3 min)

1. Go to https://github.com/settings/personal-access-tokens/new
2. **Token name:** `Card Mailbox`
3. **Expiration:** pick the longest choice (about a year). Put a reminder on your calendar to renew it.
4. **Repository access:** choose **Only select repositories** and pick `maxsworld-inbox`.
5. **Permissions:** click **+ Add permissions**, choose **Contents**, and set it to **Access: Read and write**. GitHub adds **Metadata: Read-only** by itself, which is fine.
6. Click **Generate token** and copy it. It starts with `github_pat_`. You won't see it again.

## 3. Make the mailbox on Cloudflare (5 min)

1. Sign up (free) at https://dash.cloudflare.com/sign-up
2. Open **Workers & Pages**, click **Create**, then **Create Worker** (Hello World is fine).
3. Name it `max-card-mailbox`, then click **Deploy**.
4. Click **Edit code**. Delete everything, then paste all of this file: https://raw.githubusercontent.com/rrolfe/maxsworld/main/tools/card-mailbox/worker.js
5. Click **Deploy**.
6. Go back to the worker and open **Settings → Variables and Secrets → Add**:
   - **Type:** Secret
   - **Name:** `GITHUB_TOKEN`
   - **Value:** the `github_pat_…` key from step 2

   Click **Deploy**.
7. Copy the worker's address. It looks like `https://max-card-mailbox.<your-name>.workers.dev`

## 4. Send the address to Claude

Claude will then:

- put it in `sites/card-vault/config.js` (`mailboxUrl`);
- start the hourly Card Robot (7 AM to 9 PM) and put its exact minute in `robotMinute`, so the countdown is right;
- run a test upload.

**Check that it's working:** open `https://max-card-mailbox.<your-name>.workers.dev/status`. It should say `{"ok":true,"open":true,"waiting":0}`.

**Limits built in:**

- up to 300 photos per upload (GitHub saves about 500 files an hour, so a few very big uploads in the same hour may need to keep sending a bit later);
- the mailbox says "full" when 30 uploads are waiting;
- only JPEG photos are accepted.

Nothing appears on the website until the Card Robot has checked it.
