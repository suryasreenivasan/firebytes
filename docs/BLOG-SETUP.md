# Blog setup: posting without code

Members write posts in a Google Form and sign them with their personal token. A captain approves posts in the Form's Google Sheet. The website shows approved posts on https://firebytes32734.com/blog with the author's photo and name, within a few minutes. Nobody touches GitHub.

**Tokens are secret.** They live only in a private tab of the sheet and in each member's own message. The website only ever sees a member ID, never a token, so nobody can copy someone else's token from the site.

This takes about 15 minutes, once.

## 1. Create the Google Form

Sign in with the team's Google account (or a captain's), go to forms.google.com and create a blank form called "Firebytes blog post". Add these questions **in this order**:

1. **Title** (Short answer, required)
2. **Your token** (Short answer, required). Description: "The FB-XXXX-XXXX-XXXX code you were sent."
3. **Post date** (Date, optional; if empty, the date it was submitted is used)
4. **Summary** (Short answer, optional): one sentence shown on the blog list
5. **Post** (Paragraph, required): the article. Leave a blank line between paragraphs. Links starting with https:// become clickable.
6. **Photos** (File upload, optional): allow images only, up to 5 files

In Settings, leave "Collect email addresses" **off**, so the response columns stay in the order above. The tokens identify who posted.

Uploading files makes Google ask posters to sign in to a Google account. If some members don't have one, remove the Photos question and have them paste image links in the Post instead.

## 2. Make uploaded photos viewable

Uploaded photos go into a Google Drive folder named after the form (for example "Firebytes blog post (File responses)"). In Google Drive, right-click that folder, choose **Share**, and set **General access** to **Anyone with the link, Viewer**. Without this, photos won't show on the website.

## 3. Set up the sheet

In the form, open **Responses**, then **Link to Sheets** to create the response sheet. Its first tab is called **Form Responses 1**, with columns: A Timestamp, B Title, C Your token, D Post date, E Summary, F Post, G Photos.

1. **Approval column.** In Form Responses 1, type **Publish** in the header of column H. A post appears only when its Publish cell says **Yes**. Delete the Yes to take a post down.
2. **Tokens tab (private).** Add a tab named exactly **Tokens**. Open `Tokens-tab.csv` (it came with the token list, and is not in this repository) and paste its contents into Tokens starting at cell A1, using Data > Split text to columns if needed. Column A is the token, column B the member ID.
3. **Public tab (the only one that gets published).** Add a tab named **Public**. In row 1, type these headers across A1 to H1:
   `Timestamp, Title, Member, Post date, Summary, Post, Photos, Publish`
   Then paste this formula into cell A2:

       =ARRAYFORMULA(FILTER({'Form Responses 1'!A2:B, IFERROR(VLOOKUP(TRIM(UPPER('Form Responses 1'!C2:C)), Tokens!A2:B, 2, FALSE), ""), 'Form Responses 1'!D2:H}, 'Form Responses 1'!A2:A<>""))

   It copies every response but swaps the token for the member's ID. A wrong token leaves Member blank, and the website skips that post.

## 4. Publish only the Public tab and connect it

Choose **File > Share > Publish to web**. In the first dropdown pick **Public** (not "Entire document"), in the second pick **Comma-separated values (.csv)**, and click **Publish**. Copy the link.

Paste that link into `public/blog-config.js` between the quotes:

    window.BLOG_SHEET_CSV = 'https://docs.google.com/spreadsheets/d/e/.../pub?gid=...&single=true&output=csv';

Commit and push (or ask Claude to). This step never needs repeating.

## Managing tokens

- **New member:** add them to `public/data/members.json` (ID, name, role, photo), then add a row to the Tokens tab with a new token and their ID.
- **Lost or leaked token:** change that row's token in the Tokens tab and send the member the new one. Their old posts keep showing, because posts store the member ID.
- **Someone leaves:** delete their row in Tokens.

## Notes

- Google refreshes published sheets every few minutes, so an approved post can take about 5 minutes to appear.
- Built-in posts live in `public/data/posts.json` and always show alongside the sheet's posts.
- Posts are shown as plain text, so nobody can break the page or add scripts through the form.
