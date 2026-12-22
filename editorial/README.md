# UES Insights
Open insights.html in a browser. Edit the sample, save a JSON draft for each issue and export review copies. The SAM.gov link and topic labels are fixed. Check the link before release. The editor has no database connection, tracking or delivery capability. Keep private drafts outside the repository. Run python3 editorial/check.py with Playwright and Chromium.

## Release checklist
Confirm the business mailing address, editorial approval and distribution schedule. Check for existing Resend campaigns and suppression lists before adding any delivery job. Only include confirmed subscribers, recheck eligibility before sending and deduplicate by issue and recipient. The existing database stores unsubscribe token hashes. Use a separate secure recipient link mechanism that preserves existing welcome links. Test removal, retries and a single internal delivery before releasing an issue.

The editor uses the device month to select one of twelve evergreen drafts. To prepare another month choose it and press Prepare monthly draft. Use Open draft to resume a saved file. The optional review.ics calendar event repeats on the first Monday at 9 AM local time starting January 2027. Import once. No scheduled job sends email or fetches current opportunities.
