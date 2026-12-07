Perform a full release-readiness review of 404Studio.

1. Read master plan, backlog, progress, bug tracker and decisions.
2. Check Git status and inspect all diffs.
3. Run the repository's existing install validation, lint, typecheck, tests and production build commands.
4. Test critical storefront journeys: browse/search, filter, product detail, variants, add-to-cart, cart and checkout up to a safe non-production boundary.
5. Test admin login/permissions and key admin workflows using authorized test accounts only.
6. Test AI features with safe test inputs; verify loading, error, retry and cancellation.
7. Check responsive layouts, keyboard navigation, contrast and reduced motion.
8. Review security-sensitive changes and dependency changes.
9. Separate newly introduced regressions from pre-existing failures.
10. Update QA_REPORT.md, BUG_TRACKER.md, TASK_BACKLOG.md and PROGRESS.md.

Do not deploy, publish, migrate production data or change external infrastructure. Produce a release-readiness recommendation with evidence, blockers, risks and rollback considerations.
