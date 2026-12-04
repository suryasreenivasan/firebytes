# Blog posting

Every member can post straight from the website at https://firebytes32734.com/write. No GitHub or Google accounts are needed. Captains' and officers' posts go live right away; other members' posts wait until an officer approves them on the same page.

## How it works

- Each member has a personal **posting key** (`FBK-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`). Keys are kept in a private file outside this repository and sent to each person individually.
- On /write, a member enters their key each time they post (it is never saved), writes the post, adds up to 6 photos and clicks **Publish**. The post appears on /blog with their photo, name and role (right away for officers, after approval for members).
- Officers see members' posts waiting for approval on /write and can approve or reject them. Everyone can delete their own posts; captains can delete any post.
- Photos are resized in the browser to 1600 px before upload.

## Where things live

- `worker/index.js`: the blog API, deployed with the site's Cloudflare Worker (`wrangler.jsonc`). Cloudflare redeploys it automatically when `main` is pushed.
- Posts and photos are stored in a SQLite-backed Durable Object on Cloudflare's free plan.
- `worker/keys.json`: SHA-256 hashes of the posting keys, who each belongs to, and their role (`captain`, `officer` or `member`). The keys themselves are never stored here, and a 125-bit key can't be recovered from its hash.
- `public/data/members.json`: names, roles and photos shown on posts.
- `public/data/posts.json`: built-in posts that always show.

## Adding a member, changing a role, or replacing a lost key

1. Generate a key and its hash (Python):

       python -c "import secrets,hashlib;A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';k='FBK-'+'-'.join(''.join(secrets.choice(A) for _ in range(5)) for _ in range(5));print(k);print(hashlib.sha256(k.encode()).hexdigest())"

2. Send the key (first line) to the person privately.
3. In `worker/keys.json`, add the hash (second line) with their member ID from `public/data/members.json` and their role. To promote someone, change their role. To revoke a key, delete its entry.
4. Commit and push. Cloudflare redeploys within a minute or two.
