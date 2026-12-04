# Blog setup: posting without code

Officers write posts in a Google Form. A captain approves them in the Form's Google Sheet. The website reads the sheet and shows approved posts on https://firebytes32734.com/blog within a few minutes. Nobody touches GitHub.

This takes about 10 minutes, once.

## 1. Create the Google Form

Sign in with the team's Google account (or a captain's), go to forms.google.com and create a blank form called "Firebytes blog post". Add these questions. The website finds them by their wording, so keep the key word in each title.

1. **Title** (Short answer, required)
2. **Your name** (Short answer, required)
3. **Post date** (Date, optional; if empty, the date it was submitted is used)
4. **Summary** (Short answer, optional): one sentence shown on the blog list
5. **Post** (Paragraph, required): the article. Leave a blank line between paragraphs. Links starting with https:// become clickable.
6. **Photos** (File upload, optional): allow images only, up to 5 files

In Settings, turn on "Collect email addresses" or restrict the form to your school/Google domain so only officers can submit. Share the form link with your officers.

## 2. Make uploaded photos viewable

Uploaded photos go into a Google Drive folder named after the form (for example "Firebytes blog post (File responses)"). In Google Drive, right-click that folder, choose **Share**, and set **General access** to **Anyone with the link, Viewer**. Without this, photos won't show on the website.

Photos can also be pasted as links in the Post text instead, as long as the link ends in .jpg, .png or .webp.

## 3. Add the approval column

In the form, open **Responses**, then **Link to Sheets** to create the response sheet. In that sheet, add a new column at the end with the header **Publish**. A post appears on the website only when its Publish cell says **Yes**. Captains type Yes to approve, or leave it blank to hold a post back. Delete the Yes to take a post down.

## 4. Publish the sheet and connect it

In the sheet, choose **File > Share > Publish to web**. Pick the responses tab, choose **Comma-separated values (.csv)**, and click **Publish**. Copy the link it gives you.

Paste that link into `public/blog-config.js` between the quotes:

    window.BLOG_SHEET_CSV = 'https://docs.google.com/spreadsheets/d/e/.../pub?gid=...&single=true&output=csv';

Commit and push (or ask Claude to). After that, every approved post shows up on its own; this step never needs to be repeated.

## Notes

- Google refreshes published sheets every few minutes, so a newly approved post can take up to about 5 minutes to appear.
- Built-in posts live in `public/data/posts.json` and always show alongside the sheet's posts.
- Posts are shown as plain text, so nobody can break the page or add scripts through the form.
