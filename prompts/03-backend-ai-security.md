Execute the backend, AI and security workstreams for 404Studio.

Map the actual services, API routes, data stores, queues, cache, realtime events, AI providers, prompt templates, RAG retrieval and environment variable names. Do not print secret values.

Priorities:
- Authentication and server-side authorization.
- Input validation and consistent errors.
- Data isolation and safe database access.
- File upload validation and storage controls.
- Rate limiting and abuse controls where appropriate.
- AI provider timeout, retry, cancellation and error handling.
- Prompt/RAG traceability and evaluation.
- Safe logging without customer data or credentials.
- Redis/queue/realtime reliability where used.
- Tests for critical flows.

Preserve existing API contracts and database schema unless a change is explicitly approved. Never run destructive operations against production. Do not rotate or expose keys. Do not send private data to new external services. Document risks and request approval for breaking or destructive changes.
