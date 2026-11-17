# Jeff Bucks Market

A small classroom simulation built with Next.js and Supabase. Students can create an account, receive manually approved Jeff Bucks awards, trade teacher shares, view the D.Coin market index, and see shared market updates. It does not use real money or real market data.

## 1. Connect the existing Supabase project

1. In Supabase, open **SQL Editor**, paste `supabase/schema.sql`, and run it.
   Then run `supabase/admin_controls.sql` in the SQL Editor to enable admin price and market-listing controls.
   Run `supabase/remove_bucks.sql` as well to enable admin Jeff Bucks deductions.
   Run `supabase/delete_teacher.sql` to enable permanent deletion for unused teacher stocks.
   Finally, run `supabase/stock_liquidation.sql` so removals refund current holders automatically. After appointing your first admin, run `supabase/user_admin_and_profiles.sql` to enable user controls, profile customization, and lower-level admins. This converts existing admins into overall admins. Then run `supabase/trade_slippage_remove_dcoin.sql` to make D.Coin read-only and update trade pricing; any existing D.Coin holdings are refunded at the index value. Run `supabase/teacher_roles_and_prizes.sql` last to enable teacher accounts and the prize market. Then run `supabase/critical_thinking_activity.sql` for the English activity.
2. In **Project Settings → API Keys**, copy the project URL and the **publishable** key. Do not use a secret/service-role key in this website.
3. Copy `.env.example` to `.env.local` and fill in those two values.
4. Run `npm install` then `npm run dev`; open the local address shown by Next.js.
5. Create your own login first. In Supabase SQL Editor, run the final one-time admin update in `supabase/schema.sql`, replacing `YOUR_EMAIL_HERE` with your email.
6. In the app's **Admin** tab, add teacher stocks, award Jeff Bucks, edit accounts, and manage holdings. Overall admins can appoint regular admins in the app; appoint overall admins only in Supabase by setting their profile role to `superadmin`.

New accounts start at 0 Jeff Bucks so awards stay teacher controlled. If Supabase email confirmation is enabled, students confirm their email before signing in.

## 2. Set up the English writing activity

Run `supabase/critical_thinking_activity.sql` in Supabase SQL Editor after the existing setup scripts. Students can choose from five prompts and submit up to five responses per day. Teachers and admins review them in the **Grade writing** tab and leave a comment. Scores adjust JB by rubric: 0 = −10, 1 = −5, 2 = 0, 3 = +5, and 4 = +10. Balances can go below zero so score deductions are applied in full. Students see scores, comments, and their own past work in **Notifications**; teachers/admins can review all submissions and grading history. No external AI service or extra API key is used.

## 3. Put it on Vercel

Import this folder as a new Vercel project. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under **Project Settings → Environment Variables**, then deploy. Redeploy after changing environment variables.

## How the MVP works

- Teacher stocks start at the admin-set price. Each whole share bought raises its quote by 0.5%; each share sold lowers it by 0.5%, with a JB 0.10 floor. Trades execute at the post-trade quote, so each trade includes the price movement it causes. D.Coin is a read-only market index, not an investable asset.
- D.Coin is a read-only classroom index. Its quote is JB 100 times the average current-to-starting price ratio of active teacher stocks.
- Supabase database functions apply trades and awards atomically. Row Level Security blocks direct browser edits to balances, holdings, transactions, and prices.
- Supabase Realtime refreshes market quotes for signed-in users. Personal balances and activity refresh for the affected account.

## Before inviting students

Review Supabase **Authentication → URL Configuration** and set the deployed Vercel domain as the Site URL/allowed redirect URL. Keep account recovery enabled for your chosen login method. Check your school's policies before collecting student email addresses, and use school-approved accounts.

