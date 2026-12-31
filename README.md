# Maa & Papa Health Tracker

A small mobile-friendly React app for recording daily routines and health measurements for Maa and Papa. GitHub Pages can host the frontend; Supabase provides authentication and the database.

## 1. Create the Supabase project

1. Create a free project at https://supabase.com.
2. In **Project Settings → API**, copy the Project URL and the publishable/anon key.
3. In **Authentication → Providers**, keep Email enabled. Disable public sign-ups after creating the accounts you need. Use strong, unique passwords.
4. Open **SQL Editor**, paste and run `supabase/schema.sql`.

## 2. Create user accounts and connect them to profiles

Create three accounts in Supabase Authentication: one administrator account for you, one for Maa, and one for Papa. Then run SQL like the following, replacing the three email addresses with the exact account emails. The query maps each login to its role and person profile.

```sql
-- Replace the email addresses before running.
insert into public.household_members (user_id, role, person_id)
select id, 'admin', null from auth.users where email = 'YOUR_ADMIN_EMAIL';

insert into public.household_members (user_id, role, person_id)
select u.id, 'person', p.id
from auth.users u cross join public.people p
where u.email = 'MAA_EMAIL' and p.display_name = 'Maa';

insert into public.household_members (user_id, role, person_id)
select u.id, 'person', p.id
from auth.users u cross join public.people p
where u.email = 'PAPA_EMAIL' and p.display_name = 'Papa';
```

The administrator can see both profiles. Maa and Papa can only see and edit their own records. The app does not include public sign-up.

## 3. Run locally

Install Node.js (LTS), then from this folder:

```bash
npm install
cp .env.example .env.local
```

Edit `.env.local` with your Supabase URL and publishable/anon key. Then run:

```bash
npm run dev
```

Open the local URL shown by Vite. Test sign-in with all three accounts and verify that Maa and Papa cannot access each other's records.

## 4. Deploy to GitHub Pages

The project is a static Vite app. For a repository named `maa-papa-health-tracker`, set `base: '/maa-papa-health-tracker/'` in `vite.config.js` (create the file if needed), then use the included `.github/workflows/deploy.yml` workflow. For a simpler first deployment, use GitHub Pages with a Vite build workflow and configure the repository's Pages source to **GitHub Actions**. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as repository Actions variables, and have the workflow write them into the build environment. Never add a service-role key.

Important: GitHub Pages sites may be publicly reachable. This app therefore requires Supabase sign-in and relies on database Row Level Security. Do not store medical records in the GitHub repository or commit `.env.local`.

## Notes

- Daily checklist fields are habits, not medical recommendations. Use only activities appropriate for each person's clinician-approved plan.
- Methi water is optional and is not a diabetes treatment. It should not replace prescribed medication.
- Glucose checks and clinical measurements should be recorded at the frequency advised by each person's clinician.
- Free Supabase projects may pause after inactivity and do not include automatic backups. Export important records periodically.
