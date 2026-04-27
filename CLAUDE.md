# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Dev server on port 3000
npm run build     # Production build (Vite)
npm run preview   # Preview production build
npm run lint      # TypeScript type check only (tsc --noEmit)
npm run clean     # Remove dist/
```

No test framework is configured.

Environment: copy `.env.example` to `.env` and set `GEMINI_API_KEY`.

## Architecture

**React 19 + TypeScript + Vite SPA** backed by Firebase Firestore, deployed via Google AI Studio / Cloud Run.

### Data hierarchy

```
Tribe (القبيلة)
  └─ Clan (العشيرة)
      └─ Branch (الفخذ)
          └─ Family (الأسرة)
              └─ Individual (الفرد)
```

Every entity has a `status` field with a `pending → approved | rejected` workflow. Only approved entities are publicly visible; admins review via `AdminReview.tsx`.

### Firebase collections

| Collection | Purpose |
|------------|---------|
| `users` | Profiles + roles |
| `tribes` / `clans` / `branches` / `families` | Hierarchy entities |
| `individuals` | Person records (genealogical data, education, profession) |
| `comments` | Comments on individuals |

Firestore security rules are in `firestore.rules`. Public reads are allowed on all collections; writes require authentication. Admin-only mutations (approve, delete, user management) are enforced in rules.

### Role system

Roles in descending authority: `global_admin > tribe_admin > clan_admin > branch_admin > family_admin > user`.

The global admin email is hardcoded as `alsalamkulturzentrum@gmail.com` in the codebase.

`UserProfile.managedEntities` (array) holds the IDs an admin can manage. A legacy single-entity field `managedEntityId` also exists.

### Key source files

| File | Responsibility |
|------|---------------|
| `src/App.tsx` | Root routing, RTL sidebar layout, auth guard |
| `src/firebase.ts` | Firebase init, Firestore and Auth exports |
| `src/Dashboard.tsx` | Analytics: stats, education/profession Recharts charts, PDF export |
| `src/InteractiveTree.tsx` | D3-based interactive family tree |
| `src/HierarchyView.tsx` | Browse tribes → clans → branches → families |
| `src/HierarchyManagement.tsx` | CRUD for all hierarchy levels |
| `src/DataEntry.tsx` / `EditIndividual.tsx` | Add / edit individual records (React Hook Form + Zod) |
| `src/IndividualDetails.tsx` | Detailed person view with photo carousel |
| `src/AdminReview.tsx` | Approve / reject pending submissions |
| `src/UserManagement.tsx` | Assign and revoke roles |

### State management

No Redux or global context — local `useState` plus Firebase `onSnapshot` real-time listeners. Data flows down via props.

### Form validation

React Hook Form + Zod schemas. Firestore rules enforce server-side constraints.

### Styling

Tailwind CSS 4 (via `@tailwindcss/vite`). The UI is Arabic-first (`dir="rtl"`). Heritage color palette defined as CSS custom properties (gold, dark brown, cream). Print-safe classes (`no-print`) are used throughout for PDF export.

### PDF export

`jsPDF` + `html2canvas` convert dashboard/tree views to PDF from `Dashboard.tsx`.

### AI integration

`@google/genai` is available; the Gemini API key is injected at build time via `process.env.GEMINI_API_KEY` in `vite.config.ts`.

### HMR

Hot Module Replacement is disabled via the `DISABLE_HMR` env var for Google AI Studio compatibility.
