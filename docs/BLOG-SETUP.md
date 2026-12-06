# Blog posting

Every member can post straight from the website at https://firebytes32734.com/write. No GitHub or Google accounts are needed. Captains' and officers' posts go live right away; other members' posts wait until an officer approves them on the same page.

## How it works

- Each member has a personal **posting key** (`FBK-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`). Keys are kept in a private file outside this repository and sent to each person individually.
- On /write, a member enters their key each time they post (it is never saved), writes the post, adds up to 6 photos and clicks **Publish**. The post appears on /blog with their photo, name and role (right away for officers, after approval for members).
- Officers see members' posts waiting for approval on /write and can approve or reject them.
- Everyone can edit or delete their own posts. Captains see every post on /write, including scheduled ones, and can edit or delete any of them. When a member edits a published post, it goes back for approval.
- A post dated in the future stays hidden on /blog until that day.
- Photos are resized in the browser to 1600 px before upload.

## Where things live

- `worker/index.js`: the blog API, deployed with the site's Cloudflare Worker (`wrangler.jsonc`). Cloudflare redeploys it automatically when `main` is pushed.
- Posts and photos are stored in a SQLite-backed Durable Object on Cloudflare's free plan.
- `worker/keys.json`: SHA-256 hashes of the posting keys, who each belongs to, and their role (`captain`, `officer` or `member`). The keys themselves are never stored here, and a 125-bit key can't be recovered from its hash.
- `public/data/members.json`: names, roles and photos shown on posts.
- `public/data/posts.json`: built-in posts. The blog API copies each one into its store once (matched by date and title), and from then on it is edited or deleted on /write like any other post. Changing a post in this file afterwards does nothing; adding a new post here does copy it in. The blog only reads this file if the API can't be reached.

## Adding a member, changing a role, or replacing a lost key

1. Generate a key and its hash (Python):

       python -c "import secrets,hashlib;A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';k='FBK-'+'-'.join(''.join(secrets.choice(A) for _ in range(5)) for _ in range(5));print(k);print(hashlib.sha256(k.encode()).hexdigest())"

2. Send the key (first line) to the person privately.
3. In `worker/keys.json`, add the hash (second line) with their member ID from `public/data/members.json` and their role. To promote someone, change their role. To revoke a key, delete its entry.
4. Commit and push. Cloudflare redeploys within a minute or two.

## Sign-in alerts on Robolyst

Whenever someone signs in on /write, the member whose key was used gets a Robolyst message ("New sign-in with your blog posting key") with the time, rough location and device. Robolyst delivers it by email, phone push and in-app, so it works like Google's new sign-in alerts. If someone gets one they didn't expect, replace their key (see above).

- It needs a Robolyst API key with write access, made in Robolyst under Settings > API keys. Messages come from whoever made that key.
- Store it in Cloudflare as a secret, never in this repository: Workers & Pages > firebytes > Settings > Variables and Secrets > Add, type Secret, name `ROBOLYST_KEY`. Without it, sign-ins still work and no alerts are sent.
- `worker/robolyst-members.json` maps each member ID to their Robolyst roster ID. Add new members there when you give them a key.
- If an alert can't be sent, the reason is logged (Workers & Pages > firebytes > Logs).

