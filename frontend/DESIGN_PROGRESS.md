# HireProof AI — Design Rebuild Progress

- [x] **Prep:** `API_MAP.md` written, `design.md` added to `.gitignore`, `@fontsource/figtree`, `@fontsource/bagel-fat-one`, `@radix-ui/react-dialog`, `@radix-ui/react-tabs`, `@radix-ui/react-tooltip`, `motion` installed.
- [x] **Phase 1:** Colours (Porcelain/Cobalt + Deep Indigo Night, WCAG AA verified), fonts (Latin subsets), clay tokens, `CardContent` padding fix, `Button`/`Badge` upgrades, semantic role colours in layouts.
- [ ] **Phase 2:** Shared clay component system (`Button`, `Card` variants, `Input`, `Select`, `Textarea`, `SkillPiece`, `ScoreRing`, `Tabs`, `Dialog`, `Toast`, `Tooltip`, `Stepper`, `FileDrop`, `EmptyState`, `Table`, `CommandPalette`).
- [ ] **Phase 3:** Grouped navigation (5 candidate sections, Ctrl+K search, mobile nav, remove unused `AppShell.tsx`) and rebuilt Candidate `DashboardPage`.
- [ ] **Phase 4:** Rebuilt `LandingPage` (interactive clay resume + skill piece drag/tap demo, fixed sample try-it demo, How it works, Honesty promise, FAQ, footer) and `AuthPage` (2-col, clay role cards, 3-step register stepper, 6-box email code input, password toggle + length check, plain "email code" wording).
- [ ] **Phase 5:** Core journeys — `SkillProofPage` (clay piece shelf, verification flip animation, evidence drawer), `ResumeBuilderPage` (split screen editor + live preview, unsaved mark), `ApplicationsPage` (Kanban board with drag + menu fallback + table view).
- [ ] **Phase 6:** Remaining candidate pages (`ProfilePage`, `DocumentsPage`, `ResumeAnalyzerPage`, `JobGuidancePage`, `JobDiscoveryPage`, `MatchAICandidatePage`, `RejectionsPage`, `RoadmapPage`, `SettingsPage`, `NotifySettingsPage`), `ConnectPage`, and `RecruiterPage` / `MatchAIRecruiterPage`.
- [ ] **Phase 7:** Flat-style Admin pages (`AdminPage`, `MatchAIAdminPage`, `ConnectModerationAdminPage`, `NotifyAdminPage`), motion & accessibility polish, final `API_MAP.md` parity audit, `npm test` + `npm run build`.
