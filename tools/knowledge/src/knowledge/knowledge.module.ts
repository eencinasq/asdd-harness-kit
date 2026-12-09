import { Module } from '@nestjs/common';

import { KnowledgeService } from './knowledge.service.ts';
import { KnowledgeTools } from './knowledge.tools.ts';

/**
 * Knowledge index and learning patterns (formerly .agents/mcp/knowledge-server.mjs) for the harness the global
 * WorkspaceRoot resolves per call: HARNESS_ROOT, else the client's first `file://` root, else the working directory.
 */
@Module({
	providers: [KnowledgeService, KnowledgeTools],
})
export class KnowledgeModule {}
