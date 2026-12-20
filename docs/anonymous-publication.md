# Anonymous publication

The deployed client reads communityPrompts for community, search and visitor detail pages. The original prompts collection keeps account ownership, private media and project membership. The two documents share a prompt ID. Only the original contains account IDs. Use the helpers in src/lib/promptWrites.js to keep both records synchronized. The Firestore rules enforce paired writes for publishing, unpublishing and deletion. An anonymous public document must omit all attachment and author profile fields.

The initial production migration created 101 public copies without changing the originals. Do not redeploy the older public-read rules or the previous client. Admin SDK imports bypass client security rules and must also use the public field allowlist.

Previews upload to the private Supabase bucket. Only named public posts move previews to the public bucket on save. An older non-seed post had four files in the public bucket before this release. The public copy omits them. Previously distributed URLs require separate remediation by the storage administrator or file owner. No seed prompt has media.

## Checks

Run npm run typecheck, npm test and npm run build with the repository dependencies installed. With a fresh Firestore emulator on 127.0.0.1 port 8787 using project demo-prompt-privacy and firestore.rules, run the integration test below. It uses synthetic users and accepts the original seed Markdown as an optional argument.

    node scripts/privacy-emulator.mjs /path/to/prompt-lab-seed-library-v02.md

The production verification script reads the signed-out Firestore feed, checks each seed detail by title and content, then confirms that direct original reads are denied. It does not write documents. To check for personal names or handles, set PROMPT_PRIVATE_TERMS locally to a comma-separated list before running the script.

    node scripts/verify-community.mjs /path/to/prompt-lab-seed-library-v02.md

Keep the production Vite configuration local. Deployment targets are firestore:rules and hosting:prompt-lab-app on prompt-library-60332. Cloud Functions are not required.
