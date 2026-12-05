/// <reference lib="dom" />
/**
 * Testability view entry (C09; REQ-001 c3): shows the `qa_review_testability` result (criteria, verdicts, rewrites for
 * the PO, counts) through the shared runtime, which also handles paging (REQ-006 c2), refusals and the text-summary
 * fallback (REQ-006 c1).
 */
import { startView } from '../shared/app.ts';
import { isTestabilityPayload, renderTestability } from './render.ts';

const root = document.getElementById('app');
if (!root) throw new Error('testability.html: missing #app');

void startView({
	name: 'QA Studio Testability',
	root,
	isPayload: isTestabilityPayload,
	renderData: renderTestability,
});
