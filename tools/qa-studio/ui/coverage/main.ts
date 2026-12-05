/// <reference lib="dom" />
/**
 * Coverage view entry (C09; REQ-005 c4): shows the `qa_coverage` result (requirement → case → test → last result rows,
 * gaps, orphans, invalid case files, counts) through the shared runtime, which also handles paging with
 * `qa_next_page` (REQ-006 c2), refusals and the text-summary fallback (REQ-006 c1).
 */
import { startView } from '../shared/app.ts';
import { isCoveragePayload, renderCoverage } from './render.ts';

const root = document.getElementById('app');
if (!root) throw new Error('coverage.html: missing #app');

void startView({
	name: 'QA Studio Coverage',
	root,
	isPayload: isCoveragePayload,
	renderData: renderCoverage,
});
