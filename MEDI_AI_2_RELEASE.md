# Medi AI 2.0

Server-selected models: GPT-6 Luna (short summaries and platform documentation), GPT-6.2 Sol (academic generation, curriculum extraction and marking), with GPT-5.6 Luna and GPT-6 Sol fallback respectively **only** on explicit model unavailability. GPT-6.3 Astra is opt-in via the server environment variable MEDI_ENABLE_ASTRA=true for long, complex curriculum/marking tasks; leave disabled unless its additional cost and access are validated.

The gateway bounds input/output, asks the provider not to store completions, avoids automatic retries on quota/errors, rejects incomplete/refused responses and records model, request ID and token counts with estimated uncached USD cost. This estimate excludes unknown-price/legacy records and is not an invoice. No prompt or answer text is written to the usage log. Provider data retention is subject to the provider account's settings; store:false is not a guarantee of zero retention.

The per-user daily request cap is 60 students / 120 tutors and administrators by default (UTC day, shared across AI calls), configurable with MEDI_STUDENT_REQUESTS_PER_DAY and MEDI_TUTOR_REQUESTS_PER_DAY (1–1000); existing per-mode limits remain. This is not a platform-wide spend cap. Objective-only marking never consumes a provider request.

Existing tutor review/release policies and quiz progression behavior are retained. AI essay markers cannot overwrite a previously marked/released attempt; a concurrency check prevents writing a stale response. Low confidence, missing rubric and over-limit marks are flagged. Seminar and shared exam drafts cannot silently substitute zero for malformed responses. Standard exam draft results are schema constrained and validated before suggestion saving. AI results are not clinically validated or automatically web-grounded. Review all materials and final scores.

Contextual study link supplies only the unlocked lesson title and visible learning objectives. Users review the input before sending. Conversation history is session-local, with up to six messages and 18,000 characters sent; no privileged roles from client history are honored. Curriculum imports warn if source content is clipped; null numbers are no longer converted to zero.

## Deployment

Use the existing Firebase project secret OPENAI_API_KEY. Run builds and tests:
```sh
npm --prefix functions run build
npm run build
node --test tests/medi-ai-overhaul.test.mjs
npm test
firebase deploy --project medical-elites-lms --only functions:medicalElitesAi,functions:aiMarkEssayAttempt,functions:aiMarkSeminarAudienceAttempt,functions:aiMarkTutorSharedContentAttempt,functions:saveTutorAssessmentMarking,functions:getPlatformOverviewSnapshot,hosting
```

Verify role-restricted callables, examine the model shown in Medi, test a synthetic essay and tutor review, test the admin model usage table, and confirm the previous learning-progress and marketplace paths still work. No Firestore or Storage rule deployment is required.
