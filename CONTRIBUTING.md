# Contributing and integration feedback

Public visibility permits review; no open-source license is currently granted. Before submitting code for redistribution, clarify permission with the maintainer. Public issue discussions should cover reproducible client bugs, documentation or public catalogue integration questions only. Do not attach customer records, commercial terms, secrets or private backend source.

Use a separate branch and synthetic fixtures. Run npm ci, npm test, npm run build, npm run verify:dist and npm run test:browser. Browser tests use isolated fixtures. Do not add production API calls or transactions to CI. Keep consumer navigation, accessibility, offline handling and performance budget intact. Producer contract changes require producer review. No merge or deployment without maintainer approval.
