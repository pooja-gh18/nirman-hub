# 🌱 NIRMAN Hub

**NIRMAN – Youth for Purposeful Life**

A learning and reflection website that accompanies youth through their Nirman journey: preparing before Workshop .1, following a 12-month action plan, and looking back at Workshop .2.

## The journey

| Stage | What the youth does |
|---|---|
| Before Workshop .1 | Completes the preworkshop material assigned to the batch |
| At Workshop .1 | Creates a 12-month action plan and writes a letter to self |
| The 12 months | Follows the plan and reflects after each activity |
| From Workshop .2 | Opens the letter and looks back on the journey |

## Features

### For youth
- Google sign-in, with separate login and sign-up pages
- Action plan built from books, movies, articles and videos
- Calendar with pending and completed activities
- Reflections, points and progress tracking
- Illustrated journey path
- Letter to self, locked until Workshop .2
- Batch photo memories
- Community groups with live chat and message reporting
- Profile settings in English, Hindi and Marathi
- Email reminders for scheduled activities

### For admins
- Create and manage batches and workshop dates
- Add or remove preworkshop material
- View batch and individual progress, and download CSV reports
- Read youth reflections
- Review reported chat messages

## Privacy

- Row Level Security controls access to data in the database.
- Admins can read reflections, and youth are told this before writing. Reflections written before this was introduced stay private.
- Admins cannot read letters or private chats. They see only messages that are reported.
- Photos are visible to the youth of that batch and to admins.

## Tech stack

### Frontend
- [Next.js](https://nextjs.org) (App Router) and React
- TypeScript
- Tailwind CSS for responsive layouts
- SVG and CSS animations for the profile frame and loader
- Translation files for English, Hindi and Marathi

### Backend
- Next.js Server Actions and API routes on Vercel serverless functions
- Vercel Cron Jobs for daily reminders
- [Resend](https://resend.com) for reminder emails

### Database and services ([Supabase](https://supabase.com))
- PostgreSQL database
- Authentication with Google OAuth
- Storage for batch photos, profile pictures and banners
- Realtime for live chat
- Database functions and triggers for progress reports and moderation

### Security
- Row Level Security on tables and storage
- Role-based access for youth and admin
- Secret keys kept in environment variables
- Token-protected reminder route

### Hosting and tooling
- [Vercel](https://vercel.com), with automatic deployment from GitHub
- Git and GitHub
- Node.js and npm
- ESLint

## Architecture

```
Browser (phone / tablet / laptop)
        |
Next.js on Vercel ----> Resend (emails)
        |
Supabase (Auth, PostgreSQL, Storage, Realtime)
```

## Getting started

### Prerequisites
- Node.js (LTS)
- A Supabase project
- A Google OAuth client
- A Resend account

### Installation

```bash
git clone https://github.com/pooja-gh18/nirman-hub.git
cd nirman-hub
npm install
```

### Environment variables

Copy `.env.example` to `.env.local` and fill in your values. It should include your Supabase keys, `RESEND_API_KEY`, `CRON_SECRET` and `NEXT_PUBLIC_APP_URL`.

Never commit `.env.local`.

### Database setup

1. Run the SQL files in `supabase/migrations/` in order, using the Supabase SQL Editor.
2. Import the learning resources into the `resources` table.
3. Enable Google under **Authentication → Providers**, and add your site addresses under **URL Configuration**.
4. Sign in once, then make your account an admin:

```sql
update profiles set role = 'admin'
where email = 'your-email@example.com';
```

### Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deployment

1. Import the repository into Vercel.
2. Add the environment variables.
3. Choose a function region close to your Supabase region.
4. Deploy. A daily cron job sends the reminders.

To email all users, verify your own domain in Resend and update the sender address in `src/lib/reminders.ts`.

## Project structure

```
src/
  app/          Pages and routes
  components/   Reusable UI
  lib/          Data access and server logic
  types/        Shared types
supabase/
  migrations/   Database schema and security rules
public/         Images and static files
```
