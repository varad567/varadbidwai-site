# If client details leak

Do these in order. Write down the time you first knew: the 72-hour clock starts there.

1. **Stop it.** Change the leaked key: Supabase (secret key), Resend, Daily, then save the new one in Cloudflare. If someone got into the admin page, change CRON_SECRET, which signs everyone out and breaks old call links for the host. If you can't tell what leaked, change all four.
2. **Save the evidence.** Export Supabase and Cloudflare logs and the `private.access_log` table before they roll over.
3. **Tell the Data Protection Board straight away**: what happened, how big, when, where, and what it's likely to do to people. (Duty starts 13 May 2027.)
4. **Tell every person affected straight away**, by email, in plain words: what happened and when; what it could mean for them; what you're doing; what they should do; and hello@varadbidwai.com for questions.
5. **Within 72 hours, send the Board the full report**: updated facts, the cause, what you did, who caused it if known, how you'll stop a repeat, and proof you told people.
6. **Within 6 hours of noticing, report to CERT-In** too (check the current address on cert-in.org.in). It may not bind a one-person business, but report anyway.

# When someone asks about their details

- Send them to /details first. It does almost everything by itself.
- Birth details to correct, notes to show, or a nominee: do it within seven days. Put "Varad Atul Bidwai, hello@varadbidwai.com" in the reply (rule 9).
- When the site emails you that someone deleted their details, delete their booking emails from Gmail (bin too), then that email.

# Complaints

Reply within 48 hours with a number (VB-2026-001, 002...) and answer within one month. Keep the list in a note.
