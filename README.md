# AI Career Roadmap Generator

An AI-powered career planning application that analyzes skill gaps per career goal and generates personalized, milestone-driven learning roadmaps using a local LLM (Ollama) with graceful fallback.

## Key Features
- **Two-Step AI Pipeline**:
  1. **Per-Goal Gap Analysis**: Classifies user skills into `already_relevant`, `transferable`, and `not_relevant` for each target role, producing `readiness_percent`, `skills_to_strengthen`, and `skills_to_learn`.
  2. **Personalized Roadmap Generation**: Uses only relevant/transferable/missing skills, enforces unique skills and resources per phase, strips duplicate `Phase N:` prefixes, and generates role-specific milestones.
- **Target Date Timeline Modes**:
  - **Fit to my target date**: Compresses/prioritizes high-priority skills into `available_weeks` and flags deferred skills.
  - **Use AI-recommended timeline**: Full roadmap over `ai_recommended_weeks` with buffer or aggressive-timeline warnings.
- **Multi-Goal Support**: Evaluates each goal independently so unrelated skills (e.g. JavaScript for Product Manager) do not leak across goals, while highlighting shared skills.
- **Local LLM (Ollama) + Fallback**: Uses `OLLAMA_BASE_URL` / `OLLAMA_MODEL` (default `llama3.2`) with `GET /api/v1/acrg/ai/health` and automatic fallback on invalid JSON or connection errors.

## Running Tests
```bash
cd backend
npx jest tests/unit/roadmapPostProcessor.test.ts
npx tsc --noEmit
```
