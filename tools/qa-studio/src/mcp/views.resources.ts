/**
 * C05 MCP App view resources (design §2 C05, §6; REQ-001 c3, REQ-002 c2, REQ-004 c4, REQ-005 c4, REQ-006 c5).
 *
 * Registers each `ui://qa-studio/<view>.html` resource with the MCP App MIME type, as spec-drift registers its views
 * with `@Resource` from @nestjs/mcp (re-implemented, not imported; ADR-001). The HTML is read at request time by
 * `readAppHtml`, so a view that is not built is the QaFault naming the missing file.
 */

import type { ReadResourceResult } from '@modelcontextprotocol/server';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { Resource } from '@nestjs/mcp';

import { RESOURCE_MIME_TYPE, readAppHtml, viewResourceUri } from './mcp-app.util.ts';

export interface ViewResourcesDeps {
	/** Absolute folder holding the built `<view>.html` files. Defaults to this package's `dist/ui`. */
	readonly distUiDir?: string;
}

export const VIEW_RESOURCES_DEPS = Symbol('VIEW_RESOURCES_DEPS');

const TESTABILITY_URI = viewResourceUri('testability');
const CASES_URI = viewResourceUri('cases');
const COVERAGE_URI = viewResourceUri('coverage');
const TRIAGE_URI = viewResourceUri('triage');

@Injectable()
export class ViewResources {
	constructor(@Optional() @Inject(VIEW_RESOURCES_DEPS) private readonly deps: ViewResourcesDeps = {}) {}

	@Resource({
		uri: TESTABILITY_URI,
		name: TESTABILITY_URI,
		title: 'QA testability view',
		mimeType: RESOURCE_MIME_TYPE,
	})
	testability(): Promise<ReadResourceResult> {
		return readAppHtml('testability', this.deps?.distUiDir);
	}

	@Resource({ uri: CASES_URI, name: CASES_URI, title: 'QA cases view', mimeType: RESOURCE_MIME_TYPE })
	cases(): Promise<ReadResourceResult> {
		return readAppHtml('cases', this.deps?.distUiDir);
	}

	@Resource({ uri: COVERAGE_URI, name: COVERAGE_URI, title: 'QA coverage view', mimeType: RESOURCE_MIME_TYPE })
	coverage(): Promise<ReadResourceResult> {
		return readAppHtml('coverage', this.deps?.distUiDir);
	}

	@Resource({ uri: TRIAGE_URI, name: TRIAGE_URI, title: 'QA triage view', mimeType: RESOURCE_MIME_TYPE })
	triage(): Promise<ReadResourceResult> {
		return readAppHtml('triage', this.deps?.distUiDir);
	}
}
