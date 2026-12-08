# Jeff Bucks Market

Jeff Bucks Market is a classroom web app built with Next.js, React, and Supabase. It supports a simulated classroom economy with teacher stocks, prizes, student writing activities, and classroom credits called Jeff Bucks (JB). It does not use real money, real investments, or real market data.

This repository contains the application source and Supabase SQL setup scripts. Each school or project owner should connect the app to a Supabase project they control.

## Features

- Supabase email/password sign-in and student, teacher, admin, and overall-admin roles.
- A simulated teacher-stock market. Prices respond to student trades.
- D.Coin, a read-only index that tracks the average change in active teacher stocks.
- Classroom prizes that students can buy with JB and staff can mark redeemed.
- Teacher/admin JB awards and admin account, balance, stock, and prize controls.
- A writing activity with 35 original passages, human grading, student feedback, and up to five submissions per day.
- Notifications, student portfolios, editable welcome/help text, and private app feedback for overall admins.
- Overall-admin branding controls for the app name, logo letters, currency and market-index names, and visible role labels. Admins can rename teacher stocks and their symbols without changing stock IDs or holdings.
- Light/dark appearance settings, including a device-following System option.

## Pages and roles

| Page | Who can use it | Purpose |
| --- | --- | --- |
| `/home` | Signed-in users | Welcome page and page guide. The root `/` redirects here. |
| `/market` | Students and admins | Browse teacher stocks and classroom prizes. Teachers are redirected away. |
| `/my-portfolio` | Students and admins | View owned shares, prizes, recent activity, and writing history. |
| `/english-challenge` | Students and admins | Read a passage and submit a written response for human grading. |
| `/profile` | Signed-in users | Customize profile and theme, and send app feedback. |
| `/notifications` | Signed-in users | Read writing results or open staff grading work. |
| `/grade-writing` | Teachers and admins | Review and grade student writing. |
| `/admin` | Admins and overall admins | Manage users, JB, stocks, and prizes. Some controls are overall-admin-only. |
| `/add-jb` | Teachers and overall admins | Award JB to a student. Teachers do not have access to the market or portfolios. |
| `/legacy` | Anyone | Explore two offline demos of earlier student-facing problems and what changed. No real accounts or balances are used. |

The app redirects users away from pages their role cannot access. Database permissions are enforced by Supabase policies and functions as well as the app interface.

## Requirements

- Node.js and npm.
- A Supabase project.
- A Vercel account if you want to deploy the app with Vercel.

## Set up a new Supabase project

Use a new project for a new installation. In the Supabase Dashboard, open **SQL Editor** and run these files in order, one at a time:

1. `supabase/schema.sql`
2. `supabase/admin_controls.sql`
3. `supabase/remove_bucks.sql`
4. `supabase/delete_teacher.sql`
5. `supabase/stock_liquidation.sql`
6. `supabase/user_admin_and_profiles.sql`
7. `supabase/trade_slippage_remove_dcoin.sql`
8. `supabase/teacher_roles_and_prizes.sql`
9. `supabase/critical_thinking_activity.sql`
10. `supabase/app_help_feedback.sql`
11. `supabase/more_critical_thinking_prompts.sql`
12. `supabase/app_branding_and_stock_names.sql`
13. `supabase/dcoin_starting_balance.sql`

**Important:** These are setup and migration scripts, not a single script to rerun every time. In particular, `user_admin_and_profiles.sql` promotes existing `admin` accounts to overall admins when it runs. On an existing database, back it up and run only the migration you need; do not blindly rerun the full list. Read each file’s comments before applying it to an existing project.

After running the SQL files:

1. Create your own account in the app.
2. In the Supabase SQL Editor, use the one-time admin update at the bottom of `supabase/schema.sql`. Replace `YOUR_EMAIL_HERE` with the email used for your account, then run that statement. This makes that account an overall admin (`superadmin`).
3. Sign out and back in if the new role does not appear immediately.
4. Remove or rename the sample teacher stocks before inviting students.

New signups receive the `student` role. Overall admins can assign teacher and regular-admin roles in the app. Only an overall admin should assign another overall-admin role, using Supabase.

The final three scripts add 30 original writing challenges (35 total), branding/stock-name controls, and a starting balance for future accounts. Run the branding migration after `user_admin_and_profiles.sql`, because it uses the admin permission functions from that script. The prompt script is safe to run again and keeps existing submissions. Display role names are customizable labels only; the underlying role names and their permissions stay fixed. The D.Coin starting-balance migration affects only accounts created after it is applied; existing balances are unchanged.

After deployment, an overall admin can open **Admin → App names and role labels** to customize branding, role labels, and the singular/plural stock category names (for example, “Worker currency”). Admins can edit an individual stock's displayed name and symbol under **Manage teacher stocks**; this preserves its ID, price history, and student holdings.

## Configure the app

1. Copy `.env.example` to `.env.local` in the project root.
2. In Supabase, open **Project Settings → API Keys** and copy the project URL and publishable key into `.env.local`:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-publishable-key
   ```

3. Install dependencies and start the local app:

   ```bash
   npm ci
   npm run dev
   ```

4. Open the local URL printed by Next.js, usually `http://localhost:3000`.

The `NEXT_PUBLIC_` values are sent to the browser, so only use the Supabase project URL and its publishable/anon key here. **Never put a Supabase secret or service-role key in this app, `.env.example`, or any `NEXT_PUBLIC_` variable.** The database must have the included Row Level Security policies and functions configured.

To make a production build locally, run:

```bash
npm run build
```

There is no automated test script configured in this starter project yet.

## Deploy to Vercel

1. Push the repository to GitHub and import it into Vercel.
2. In Vercel project settings, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` using the same values as your local `.env.local`.
3. Deploy, then set the deployed domain in Supabase **Authentication → URL Configuration** as the site URL and an allowed redirect URL.
4. Redeploy after changing Vercel environment variables.

Do not commit `.env.local` or other environment files. `.gitignore` excludes them; `.env.example` is the safe template to commit.

## Classroom privacy and use

The app stores account email addresses, display names, balances, holdings, transactions, writing submissions, grading comments, and app feedback in the connected Supabase project. Use accounts and data approved by the school or project owner. Ask students not to include private information in writing submissions. Review the school’s privacy and technology rules before inviting students. This project does not claim to meet any particular school or legal privacy standard.

## Security

See [SECURITY.md](SECURITY.md) for security reporting and key-handling notes. Do not post credentials, student information, or other private details in public issues.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for the full text. You may use, copy, modify, and share the project, including for commercial use, as long as copies include the copyright and license notice.
