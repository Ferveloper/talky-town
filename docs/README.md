# TalkyTown Documentation

This directory contains project documentation for product, design, architecture, development and delivery.

Recommended documents:

```txt
docs/
  product-scope.md
  ux-flow.md
  design/
    design-system.md
    stitch/
  development/
    codex-phase2-prompt.md
    project-structure.md
    conventions.md
  architecture/
    adr/
  api/
  setup/
```

The documentation is part of the Master's Final Project delivery and should be kept updated during development.

Phase 4: [backend contracts](api/phase4-backend-contracts.md),
[Swagger demo](setup/phase4-demo-walkthrough.md),
[acceptance checklist](development/phase4-functional-backend-checklist.md).

Phase 5: [provider contracts](api/phase5-provider-contracts.md),
[real-runtime walkthrough/live gate](setup/phase5-real-provider-walkthrough.md),
[acceptance checklist](development/phase5-real-providers-checklist.md),
[runtime ADR](architecture/adr/0009-openai-compatible-runtime.md),
[pinning ADR](architecture/adr/0010-session-provider-pinning.md).

Phase 6: [safety policy and alias recovery](safety.md),
[contextual-safety ADR](architecture/adr/0011-contextual-safety-policy.md),
[acceptance checklist](development/phase6-child-safety-checklist.md).

Phase 7: [gamification contracts](api/phase7-gamification-contracts.md),
[Mock walkthrough/administration](setup/phase7-gamification-walkthrough.md),
[acceptance checklist](development/phase7-gamification-checklist.md),
[levels/streaks/badges ADR](architecture/adr/0012-gamification-levels-streaks-and-achievements.md),
[design system and Phase 8 handoff](design/design-system.md).

[Phase 7 full implementation and acceptance report](development/phase7-implementation-report.md).

Phase 9: [voice walkthrough](setup/phase9-voice-walkthrough.md),
[essential browser voice ADR](architecture/adr/0015-essential-browser-voice.md),
[server avatar voices ADR](architecture/adr/0016-server-avatar-voices.md),
[implementation report](development/phase9-implementation-report.md).

Phase 10: [mission contracts](api/phase10-mission-contracts.md),
[mission catalogue ADR](architecture/adr/0017-guided-mission-catalogue.md),
[first-name policy ADR](architecture/adr/0018-child-may-say-first-name.md),
[safety policy](safety.md#phase-10-first-names-in-guided-missions),
[UX flow](ux-flow.md),
[implementation report](development/phase10-implementation-report.md).

Phase 11: [adult progress contracts](api/phase11-adult-progress-contracts.md),
[adult learning report ADR](architecture/adr/0019-adult-learning-report.md),
[safety policy](safety.md#phase-11-adult-facing-text),
[UX flow](ux-flow.md),
[implementation report](development/phase11-implementation-report.md).

Phase 12: [testing strategy](development/testing-strategy.md),
[quality gates ADR](architecture/adr/0020-quality-gates.md),
[Next.js 16 upgrade ADR](architecture/adr/0021-nextjs-16-upgrade.md),
[implementation report](development/phase12-implementation-report.md).

Phase 13: [deployment guide](deployment.md),
[demo stack README](../deploy/demo/README.md),
[demo credentials and limits ADR](architecture/adr/0022-demo-credentials-rate-limiting-and-production-defaults.md),
[container deployment ADR](architecture/adr/0024-demo-container-deployment.md),
[implementation report](development/phase13-implementation-report.md),
[real-time voice study](research/realtime-voice.md) and its
[proposed ADR](architecture/adr/0023-realtime-voice.md) for a post-TFM phase.
