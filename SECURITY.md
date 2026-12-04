# Security Policy

## Reporting a security issue

Please do not post credentials, student information, or details that could put a live deployment at risk in a public issue.

If GitHub private vulnerability reporting is enabled for this repository, use that feature. Otherwise, contact the repository owner privately and ask for a secure way to share the report. If you cannot contact the owner privately, provide only a high-level description in a public issue and wait for a private channel before sharing technical details.

## Key handling

- Never commit `.env.local`, provider secrets, private keys, or service-role keys.
- Only the Supabase project URL and publishable/anon key belong in `NEXT_PUBLIC_` variables.
- Keep Supabase Row Level Security enabled and apply the project's SQL policies and role-checking functions before using the app.
- If a secret is exposed, revoke or rotate it in the provider dashboard. Removing it from the latest commit does not remove it from Git history.

## Scope

This repository is a classroom simulation. Please report security issues that could expose accounts, student writing, balances, holdings, or private feedback.
